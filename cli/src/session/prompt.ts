import type { ApiClient, ApiToolSpec, ChatCompletionRequest } from "../api/client.js";
import { TokRouterApiError } from "../api/client.js";
import { decideRetry } from "../api/retry.js";
import { parseSSEStream } from "../api/sse.js";
import { permission, type PermissionDecision } from "../permission/permission.js";
import { runHooks } from "../hooks/engine.js";
import type { HooksConfig } from "../config/schema.js";
import { describeToolCall } from "../tools/describe.js";
import type { ToolDefinition } from "../tools/types.js";
import {
  accumulateToolCallDeltas,
  collectToolCalls,
  extractReasoningDelta,
  extractTextDelta,
  extractUsage,
  partsToApiMessages,
  type StreamingToolCall,
} from "../provider/transform.js";
import { bus } from "../bus/bus.js";
import {
  createAssistantMessage,
  newPartID,
  updateMessage,
  upsertPart,
  persist,
  beginRun,
  endRun,
} from "./session.js";
import type { SessionData } from "./store.js";
import type { AssistantMessage, Part, PartInput, TextPart, ReasoningPart, ToolState } from "./types.js";

/** Ce dont la boucle a besoin de l'agent résolu — sans connaître comment il a été construit. */
export type PromptAgent = {
  name: string;
  model: string;
  systemPrompt: string;
  tools: ToolDefinition[];
  temperature?: number;
  /** Politique de permission de l'agent pour un outil donné (plan = deny sur les mutations, etc.). */
  permissionFor: (tool: ToolDefinition) => PermissionDecision;
};

export type PromptDeps = {
  client: ApiClient;
  agent: PromptAgent;
  hooks?: HooksConfig | null;
  /** Omet les outils de la requête API (modèle sans support tool-calling, confirmé par l'appelant). */
  disableTools?: boolean;
  maxSteps?: number;
  sleep?: (ms: number) => Promise<void>;
};

const DEFAULT_MAX_STEPS = 25;
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * LA boucle agentique, en parts. Contrairement au modèle plat précédent, chaque
 * tour construit un message assistant composé de parts typées émises en direct
 * sur le bus : `step-start`, `text`/`reasoning` (mises à jour à chaque delta),
 * `tool` (machine à états pending→running→completed/error), `step-finish`
 * (tokens + coût). La même boucle sert le TUI, le serveur et le mode `run` —
 * seuls les abonnés au bus diffèrent.
 */
export async function runPrompt(
  data: SessionData,
  userText: string,
  deps: PromptDeps,
): Promise<void> {
  const cwd = data.info.directory;
  const maxSteps = deps.maxSteps ?? DEFAULT_MAX_STEPS;
  const sleep = deps.sleep ?? defaultSleep;
  const toolByName = new Map(deps.agent.tools.map((t) => [t.name, t]));
  const toolSpecs: ApiToolSpec[] | undefined =
    deps.disableTools || deps.agent.tools.length === 0
      ? undefined
      : deps.agent.tools.map((t) => ({
          type: "function",
          function: { name: t.name, description: t.description, parameters: t.inputSchema },
        }));

  const controller = beginRun(data.info.id);

  const promptHook = await runHooks(deps.hooks ?? null, "UserPromptSubmit", undefined, { text: userText }, cwd);
  if (promptHook?.decision === "block") {
    bus.publish({ type: "session.error", properties: { sessionID: data.info.id, error: promptHook.reason ?? "Message bloqué par un hook." } });
    bus.publish({ type: "session.idle", properties: { sessionID: data.info.id } });
    endRun(data.info.id);
    return;
  }

  let assistant: AssistantMessage | null = null;

  try {
    for (let step = 0; step < maxSteps; step += 1) {
      if (controller.signal.aborted) break;
      assistant = createAssistantMessage(data, deps.agent.model, deps.agent.name);
      upsertPart(data, part(data, assistant.id, { type: "step-start" }));

      const request: ChatCompletionRequest = {
        model: deps.agent.model,
        messages: partsToApiMessages(data.messages, deps.agent.systemPrompt),
        stream: true,
        ...(toolSpecs ? { tools: toolSpecs } : {}),
      };

      const res = await postWithRetry(deps.client, request, controller.signal, sleep);
      if (!res.body) throw new Error("Réponse en streaming sans corps.");

      const textPart = part(data, assistant.id, { type: "text", text: "" }) as TextPart;
      let reasoningPart: ReasoningPart | null = null;
      const toolAcc = new Map<number, StreamingToolCall>();
      let sawText = false;

      for await (const event of parseSSEStream(res.body)) {
        if (controller.signal.aborted) break;

        const textDelta = extractTextDelta(event);
        if (textDelta) {
          if (!sawText) {
            upsertPart(data, textPart);
            sawText = true;
          }
          textPart.text += textDelta;
          upsertPart(data, textPart);
        }

        const reasoningDelta = extractReasoningDelta(event);
        if (reasoningDelta) {
          if (!reasoningPart) reasoningPart = part(data, assistant.id, { type: "reasoning", text: "" }) as ReasoningPart;
          reasoningPart.text += reasoningDelta;
          upsertPart(data, reasoningPart);
        }

        accumulateToolCallDeltas(toolAcc, event);

        const usage = extractUsage(event);
        if (usage) {
          assistant.tokens = { input: usage.input, output: usage.output };
          assistant.cost += usage.cost;
          upsertPart(data, part(data, assistant.id, { type: "step-finish", tokens: assistant.tokens, cost: usage.cost }));
          updateMessage(data, assistant);
        }
      }

      const toolCalls = collectToolCalls(toolAcc);
      updateMessage(data, assistant);
      await persist(data);

      if (controller.signal.aborted) {
        finishAssistant(data, assistant, "Interrompu par l'utilisateur.");
        break;
      }

      if (toolCalls.length === 0) {
        finishAssistant(data, assistant);
        bus.publish({ type: "session.idle", properties: { sessionID: data.info.id } });
        endRun(data.info.id);
        return;
      }

      for (const call of toolCalls) {
        await runToolCall(data, assistant, call, toolByName, deps, cwd);
        if (controller.signal.aborted) break;
      }
      await persist(data);
      // itération suivante : le modèle voit les résultats d'outils.
    }

    if (assistant && !assistant.time.completed) {
      finishAssistant(data, assistant, controller.signal.aborted ? "Interrompu par l'utilisateur." : `Nombre maximal d'étapes atteint (${maxSteps}).`);
    }
  } catch (err) {
    const message = err instanceof TokRouterApiError ? `${err.status} ${err.code} : ${err.message}` : err instanceof Error ? err.message : String(err);
    if (assistant) finishAssistant(data, assistant, message);
    bus.publish({ type: "session.error", properties: { sessionID: data.info.id, error: message } });
  } finally {
    permission.rejectSession(data.info.id);
    bus.publish({ type: "session.idle", properties: { sessionID: data.info.id } });
    endRun(data.info.id);
    await persist(data).catch(() => {});
  }
}

async function runToolCall(
  data: SessionData,
  assistant: AssistantMessage,
  call: StreamingToolCall,
  toolByName: Map<string, ToolDefinition>,
  deps: PromptDeps,
  cwd: string,
): Promise<void> {
  const tool = toolByName.get(call.name);
  const start = Date.now();
  const toolPartId = newPartID();
  const emit = (state: ToolState) =>
    upsertPart(data, {
      id: toolPartId,
      sessionID: data.info.id,
      messageID: assistant.id,
      type: "tool",
      callID: call.id || toolPartId,
      tool: call.name,
      state,
    });

  emit({ status: "pending" });

  if (!tool) {
    emit({ status: "error", input: {}, error: `Outil inconnu : "${call.name}".`, time: { start, end: Date.now() } });
    return;
  }

  let input: unknown;
  try {
    input = call.arguments ? JSON.parse(call.arguments) : {};
  } catch {
    emit({ status: "error", input: call.arguments, error: "Arguments JSON invalides.", time: { start, end: Date.now() } });
    return;
  }

  const title = await describeToolCall(tool, input, cwd).catch(() => call.name);
  emit({ status: "running", input, title, time: { start } });

  // Hook PreToolUse : peut court-circuiter le moteur de permission.
  const preHook = await runHooks(deps.hooks ?? null, "PreToolUse", tool.name, input, cwd);
  if (preHook?.decision === "block") {
    emit({ status: "error", input, error: preHook.reason ?? `Bloqué par un hook PreToolUse.`, time: { start, end: Date.now() } });
    return;
  }

  const decision: PermissionDecision = preHook?.decision === "approve" ? "allow" : deps.agent.permissionFor(tool);
  const response = await permission.ask({
    sessionID: data.info.id,
    messageID: assistant.id,
    toolName: tool.name,
    title,
    decision,
  });
  if (response === "reject") {
    emit({ status: "error", input, error: "Refusé (permission non accordée).", time: { start, end: Date.now() } });
    return;
  }

  try {
    const result = await tool.execute(input, { cwd, sessionID: data.info.id, messageID: assistant.id, agent: deps.agent.name });
    if (result.isError) {
      emit({ status: "error", input, error: result.output, time: { start, end: Date.now() } });
    } else {
      emit({ status: "completed", input, output: result.output, title: result.title ?? title, metadata: result.metadata, time: { start, end: Date.now() } });
    }
  } catch (err) {
    emit({ status: "error", input, error: err instanceof Error ? err.message : String(err), time: { start, end: Date.now() } });
    return;
  }

  await runHooks(deps.hooks ?? null, "PostToolUse", tool.name, input, cwd);
}

async function postWithRetry(
  client: ApiClient,
  body: ChatCompletionRequest,
  signal: AbortSignal,
  sleep: (ms: number) => Promise<void>,
): Promise<Response> {
  let attempt = 0;
  for (;;) {
    try {
      return await client.postChatCompletion(body, { signal });
    } catch (err) {
      attempt += 1;
      if (err instanceof TokRouterApiError) {
        const decision = decideRetry(attempt, { status: err.status, retryAfterSeconds: err.retryAfterSeconds });
        if (decision.shouldRetry && !signal.aborted) {
          await sleep(decision.waitMs);
          continue;
        }
      }
      throw err;
    }
  }
}

function finishAssistant(data: SessionData, assistant: AssistantMessage, error?: string): void {
  assistant.time.completed = Date.now();
  if (error) assistant.error = error;
  updateMessage(data, assistant);
}

/** Construit une part complète (id/session/message renseignés) à partir de son corps typé. */
function part(data: SessionData, messageID: string, body: PartInput): Part {
  return { ...body, id: newPartID(), sessionID: data.info.id, messageID } as Part;
}

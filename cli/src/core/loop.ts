import type { ApiClient, ApiToolSpec, ChatCompletionRequest } from "../api/client.js";
import { TokRouterApiError } from "../api/client.js";
import { decideRetry } from "../api/retry.js";
import { parseSSEStream } from "../api/sse.js";
import { appendMessage, saveSession, toApiMessages, type ConversationState, type ToolCall } from "./conversation.js";

export type ToolCallResult = { output: string; isError?: boolean };
export type ToolCallHandler = (name: string, argsJson: string) => Promise<ToolCallResult>;

export type RunTurnDeps = {
  client: ApiClient;
  /** Outils proposés au modèle — absent/vide = pas de tool-calling pour ce tour. */
  tools?: ApiToolSpec[];
  onDelta?: (textDelta: string) => void;
  onToolCall?: (name: string, argsJson: string) => void;
  /** Sans handler, un appel d'outil du modèle est simplement ignoré (comportement v0, avant que les outils existent). */
  handleToolCall?: ToolCallHandler;
  /** Répertoire sous lequel .tokcode/sessions/ est écrit — injectable pour les tests, sinon le cwd réel. */
  cwd?: string;
  /** Garde-fou anti-boucle-infinie : nombre max d'aller-retours outils pour un seul tour utilisateur. */
  maxIterations?: number;
  /** Notifié avant d'attendre une relance après un 429 (voir api/retry.ts) — pour afficher un statut, pas pour décider. */
  onRateLimited?: (waitMs: number) => void;
  /** Injectable pour les tests — évite un vrai délai dans la suite `vitest`. */
  sleep?: (ms: number) => Promise<void>;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Enveloppe un seul appel avec la politique de retry sur 429 : une relance
 * automatique au maximum, puis on laisse l'erreur remonter avec un message
 * clair plutôt que de boucler indéfiniment en plein milieu d'un tour.
 */
async function postWithRetry(
  client: ApiClient,
  body: ChatCompletionRequest,
  onRateLimited: ((waitMs: number) => void) | undefined,
  sleep: (ms: number) => Promise<void>,
): Promise<Response> {
  let attempt = 0;
  for (;;) {
    try {
      return await client.postChatCompletion(body);
    } catch (err) {
      attempt += 1;
      if (err instanceof TokRouterApiError) {
        const decision = decideRetry(attempt, { status: err.status, retryAfterSeconds: err.retryAfterSeconds });
        if (decision.shouldRetry) {
          onRateLimited?.(decision.waitMs);
          await sleep(decision.waitMs);
          continue;
        }
      }
      throw err;
    }
  }
}

type StreamAccumulator = {
  content: string;
  toolCalls: Map<number, { id: string; name: string; arguments: string }>;
};

function extractTextDelta(event: unknown): string | null {
  if (typeof event !== "object" || event === null) return null;
  const choices = (event as { choices?: Array<{ delta?: { content?: string | null } }> }).choices;
  const content = choices?.[0]?.delta?.content;
  return typeof content === "string" ? content : null;
}

function accumulateToolCallDeltas(acc: StreamAccumulator, event: unknown): void {
  if (typeof event !== "object" || event === null) return;
  const choice = (
    event as {
      choices?: Array<{
        delta?: { tool_calls?: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }> };
      }>;
    }
  ).choices?.[0];
  for (const tc of choice?.delta?.tool_calls ?? []) {
    const existing = acc.toolCalls.get(tc.index) ?? { id: "", name: "", arguments: "" };
    if (tc.id) existing.id = tc.id;
    if (tc.function?.name) existing.name += tc.function.name;
    if (tc.function?.arguments) existing.arguments += tc.function.arguments;
    acc.toolCalls.set(tc.index, existing);
  }
}

function collectToolCalls(acc: StreamAccumulator): ToolCall[] {
  return [...acc.toolCalls.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, tc]) => ({ id: tc.id, type: "function" as const, function: { name: tc.name, arguments: tc.arguments } }));
}

const DEFAULT_MAX_ITERATIONS = 25;

/**
 * Boucle agentique complète : envoie le tour, streame la réponse, et si le
 * modèle a demandé des appels d'outils, les exécute (via deps.handleToolCall)
 * puis rappelle l'API avec les résultats — jusqu'à un tour sans tool_calls
 * ou jusqu'à maxIterations.
 */
export async function runTurn(state: ConversationState, userMessage: string, deps: RunTurnDeps): Promise<ConversationState> {
  let next = appendMessage(state, { role: "user", content: userMessage });
  const maxIterations = deps.maxIterations ?? DEFAULT_MAX_ITERATIONS;
  const tools = deps.tools && deps.tools.length > 0 ? deps.tools : undefined;
  const sleep = deps.sleep ?? defaultSleep;

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    const res = await postWithRetry(
      deps.client,
      { model: next.model, messages: toApiMessages(next), stream: true, ...(tools ? { tools } : {}) },
      deps.onRateLimited,
      sleep,
    );
    if (!res.body) throw new Error("Réponse en streaming sans corps.");

    const acc: StreamAccumulator = { content: "", toolCalls: new Map() };
    for await (const event of parseSSEStream(res.body)) {
      const delta = extractTextDelta(event);
      if (delta) {
        acc.content += delta;
        deps.onDelta?.(delta);
      }
      accumulateToolCallDeltas(acc, event);
    }

    const toolCalls = collectToolCalls(acc);
    next = appendMessage(next, {
      role: "assistant",
      content: acc.content || null,
      ...(toolCalls.length > 0 ? { toolCalls } : {}),
    });
    await saveSession(next, deps.cwd);

    if (toolCalls.length === 0 || !deps.handleToolCall) {
      return next;
    }

    for (const call of toolCalls) {
      deps.onToolCall?.(call.function.name, call.function.arguments);
      const result = await deps.handleToolCall(call.function.name, call.function.arguments);
      next = appendMessage(next, { role: "tool", content: result.output, toolCallId: call.id });
    }
    await saveSession(next, deps.cwd);
    // Boucle à l'itération suivante : le modèle voit les résultats d'outils dans son prochain appel.
  }

  next = appendMessage(next, {
    role: "assistant",
    content: `(Nombre maximal d'itérations d'outils atteint pour ce tour : ${maxIterations}. Arrêt de sécurité.)`,
  });
  await saveSession(next, deps.cwd);
  return next;
}

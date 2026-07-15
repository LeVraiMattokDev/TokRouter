import { ApiClient, TokRouterApiError } from "../api/client.js";
import type { CatalogEntry } from "../api/catalog.js";
import { expandSlashCommand, parseSlashInvocation, type SlashCommand } from "./slash/registry.js";
import { createConversation } from "../core/conversation.js";
import { runTurn } from "../core/loop.js";
import { checkModelToolSupport } from "../core/model-gate.js";
import { createToolCallHandler, type PermissionAsker } from "../core/tool-runner.js";
import { toolsToApiFormat, type ToolRegistry } from "../tools/registry.js";
import { createTaskTool } from "../tools/task.js";
import type { AgentDefinition } from "../tools/agent-definitions.js";
import type { PermissionMode } from "../permissions/engine.js";
import { runHooks } from "../hooks/engine.js";
import type { HooksConfig } from "../config/schema.js";

function resolveMessage(rawMessage: string, slashCommands: Map<string, SlashCommand>): string {
  const invocation = parseSlashInvocation(rawMessage);
  if (!invocation) return rawMessage;
  const command = slashCommands.get(invocation.name);
  if (!command) return rawMessage;
  return expandSlashCommand(command, invocation.args);
}

// Pas de tty : un "ask" ne peut jamais être posé à un humain. On refuse
// plutôt que de bloquer indéfiniment en attendant une réponse qui ne viendra
// jamais — comportement fermé par défaut, cohérent avec --permission-mode
// qui reste le levier explicite pour l'automatisation. Partagé par le
// parent et par tout sous-agent lancé via Task.
const denyAskPermission: PermissionAsker = async () => "deny";

/** Mode non-interactif (`tokcode -p "message"`) — partage entièrement core/loop.ts avec le REPL Ink, seul le rendu diffère (stdout brut plutôt qu'Ink). */
export async function runPrint(
  message: string,
  opts: {
    apiKey: string;
    baseUrl: string;
    model: string;
    registry: ToolRegistry;
    permissionMode: PermissionMode;
    catalog: CatalogEntry[];
    systemPrompt: string;
    slashCommands: Map<string, SlashCommand>;
    agentDefinitions: Map<string, AgentDefinition>;
    hooks: HooksConfig | null;
  },
): Promise<void> {
  const client = new ApiClient({ apiKey: opts.apiKey, baseUrl: opts.baseUrl });
  const conversation = createConversation(opts.model, opts.systemPrompt);
  const cwd = process.cwd();
  const resolvedMessage = resolveMessage(message, opts.slashCommands);

  const promptHookDecision = await runHooks(opts.hooks, "UserPromptSubmit", undefined, { text: resolvedMessage }, cwd);
  if (promptHookDecision?.decision === "block") {
    console.error(promptHookDecision.reason ?? "Message bloqué par un hook UserPromptSubmit.");
    process.exitCode = 1;
    return;
  }

  const fullRegistry: ToolRegistry = new Map(opts.registry);
  fullRegistry.set(
    "Task",
    createTaskTool({
      client,
      model: opts.model,
      permissionMode: opts.permissionMode,
      askPermission: denyAskPermission,
      fullRegistry: opts.registry,
      agentDefinitions: opts.agentDefinitions,
      cwd,
      hooks: opts.hooks,
    }),
  );

  const tools = toolsToApiFormat(fullRegistry);
  const gate = checkModelToolSupport(opts.model, opts.catalog, tools.length > 0);
  let sendTools: typeof tools | undefined = tools;
  if (gate.kind === "no-tool-support") {
    // Pas de tty pour demander une confirmation : on avertit clairement sur
    // stderr et on continue en mode conversation seule plutôt que de bloquer
    // un usage scripté sur une question sans personne pour y répondre.
    console.error(
      `Avertissement : "${opts.model}" ne supporte pas les appels d'outils — continue en mode conversation seule (outils désactivés).`,
    );
    sendTools = undefined;
  }

  const handleToolCall = createToolCallHandler({
    registry: fullRegistry,
    cwd,
    permissionMode: opts.permissionMode,
    askPermission: denyAskPermission,
    hooks: opts.hooks,
  });

  try {
    await runTurn(conversation, resolvedMessage, {
      client,
      tools: sendTools,
      cwd,
      onDelta: (delta) => process.stdout.write(delta),
      handleToolCall,
      onRateLimited: (waitMs) => console.error(`Limite de débit atteinte — nouvelle tentative dans ${Math.ceil(waitMs / 1000)}s…`),
    });
    process.stdout.write("\n");
    await runHooks(opts.hooks, "Stop", undefined, undefined, cwd);
  } catch (err) {
    if (err instanceof TokRouterApiError) {
      console.error(`Erreur TokRouter (${err.status} ${err.code}) : ${err.message}`);
    } else {
      console.error(`Erreur : ${err instanceof Error ? err.message : String(err)}`);
    }
    process.exitCode = 1;
  }
}

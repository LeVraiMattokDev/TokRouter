import React, { useCallback, useMemo, useState } from "react";
import { Box, Text } from "ink";
import { ApiClient, type RateLimitStatus } from "../api/client.js";
import type { CatalogEntry } from "../api/catalog.js";
import { expandSlashCommand, parseSlashInvocation, type SlashCommand } from "../commands/slash/registry.js";
import { createConversation, type ConversationState } from "../core/conversation.js";
import { runTurn, type ToolCallResult } from "../core/loop.js";
import { checkModelToolSupport } from "../core/model-gate.js";
import { createToolCallHandler, type PermissionChoice } from "../core/tool-runner.js";
import { toolsToApiFormat, type ToolRegistry } from "../tools/registry.js";
import { describeToolCall } from "../tools/describe.js";
import { createTaskTool } from "../tools/task.js";
import type { AgentDefinition } from "../tools/agent-definitions.js";
import type { ToolDefinition } from "../tools/types.js";
import type { PermissionMode } from "../permissions/engine.js";
import { runHooks } from "../hooks/engine.js";
import type { HooksConfig } from "../config/schema.js";
import { MessageList } from "./MessageList.js";
import { InputBox } from "./InputBox.js";
import { PermissionPrompt } from "./PermissionPrompt.js";
import { ConfirmPrompt } from "./ConfirmPrompt.js";
import { StatusBar } from "./StatusBar.js";

type PendingPermission = { tool: ToolDefinition; detail: string; resolve: (choice: PermissionChoice) => void };
type PendingToolConfirm = { modelId: string; resolve: (confirmed: boolean) => void };

export function App({
  apiKey,
  baseUrl,
  model,
  registry,
  permissionMode,
  catalog,
  systemPrompt,
  slashCommands,
  agentDefinitions,
  hooks,
}: {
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
}) {
  const cwd = useMemo(() => process.cwd(), []);
  const [conversation, setConversation] = useState<ConversationState>(() => createConversation(model, systemPrompt));
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [runningTool, setRunningTool] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingPermission, setPendingPermission] = useState<PendingPermission | null>(null);
  const [pendingToolConfirm, setPendingToolConfirm] = useState<PendingToolConfirm | null>(null);
  const [toolLessModels, setToolLessModels] = useState<Set<string>>(new Set());
  const [rateLimitStatus, setRateLimitStatus] = useState<RateLimitStatus | null>(null);
  const [rateLimitNotice, setRateLimitNotice] = useState<string | null>(null);

  const client = useMemo(
    () => new ApiClient({ apiKey, baseUrl, onRateLimitUpdate: setRateLimitStatus }),
    [apiKey, baseUrl],
  );

  const askPermission = useCallback(
    (tool: ToolDefinition, input: unknown) =>
      new Promise<PermissionChoice>((resolve) => {
        describeToolCall(tool, input, cwd).then((detail) => {
          setPendingPermission({ tool, detail, resolve });
        });
      }),
    [cwd],
  );

  // Le tool Task est construit ici (pas dans createNativeToolRegistry) car
  // il a besoin du client API, du modèle courant et du même mécanisme de
  // permission que les appels du parent — tout ça n'existe qu'à ce niveau.
  // Recalculé à chaque changement de modèle (/model) : pas de ref à tenir à
  // jour, pas de risque de fermeture obsolète.
  const fullRegistry = useMemo(() => {
    const withTask: ToolRegistry = new Map(registry);
    withTask.set(
      "Task",
      createTaskTool({
        client,
        model: conversation.model,
        permissionMode,
        askPermission,
        fullRegistry: registry,
        agentDefinitions,
        cwd,
        hooks,
      }),
    );
    return withTask;
  }, [registry, client, permissionMode, askPermission, agentDefinitions, cwd, conversation.model, hooks]);

  const tools = useMemo(() => toolsToApiFormat(fullRegistry), [fullRegistry]);

  const rawHandleToolCall = useMemo(
    () => createToolCallHandler({ registry: fullRegistry, cwd, permissionMode, askPermission, hooks }),
    [fullRegistry, cwd, permissionMode, askPermission, hooks],
  );

  async function handleToolCall(name: string, argsJson: string): Promise<ToolCallResult> {
    setRunningTool(name);
    try {
      return await rawHandleToolCall(name, argsJson);
    } finally {
      setRunningTool(null);
    }
  }

  function handlePermissionChoice(choice: PermissionChoice) {
    if (!pendingPermission) return;
    pendingPermission.resolve(choice);
    setPendingPermission(null);
  }

  function handleModelCommand(text: string) {
    const requested = text.replace(/^\/model\s*/, "").trim();
    if (!requested) {
      setNotice(`Modèle actuel : ${conversation.model}. Usage : /model <id>`);
      return;
    }
    const entry = catalog.find((m) => m.id === requested);
    if (!entry && catalog.length > 0) {
      setNotice(`Modèle "${requested}" introuvable dans le catalogue. Utilise \`tokcode models\` pour la liste.`);
      return;
    }
    setConversation((c) => ({ ...c, model: requested }));
    setNotice(`Modèle changé : ${requested}`);
  }

  async function handleSubmit(rawText: string) {
    setError(null);
    setNotice(null);

    if (rawText.startsWith("/model")) {
      handleModelCommand(rawText);
      return;
    }

    let text = rawText;
    const invocation = parseSlashInvocation(rawText);
    if (invocation) {
      const command = slashCommands.get(invocation.name);
      if (command) {
        text = expandSlashCommand(command, invocation.args);
      } else {
        setNotice(`Commande inconnue : /${invocation.name}`);
        return;
      }
    }

    const promptHookDecision = await runHooks(hooks, "UserPromptSubmit", undefined, { text }, cwd);
    if (promptHookDecision?.decision === "block") {
      setNotice(promptHookDecision.reason ?? "Message bloqué par un hook UserPromptSubmit.");
      return;
    }

    const activeModel = conversation.model;
    const gate = checkModelToolSupport(activeModel, catalog, tools.length > 0);

    let sendTools: typeof tools | undefined = tools;
    if (gate.kind === "no-tool-support") {
      if (!toolLessModels.has(activeModel)) {
        const confirmed = await new Promise<boolean>((resolve) => {
          setPendingToolConfirm({ modelId: activeModel, resolve });
        });
        if (!confirmed) {
          setNotice("Message non envoyé. Change de modèle avec `/model <id>` ou confirme le mode sans outils.");
          return;
        }
        setToolLessModels((prev) => new Set(prev).add(activeModel));
      }
      sendTools = undefined;
    }

    setBusy(true);
    setStreamingText("");
    setRateLimitNotice(null);
    try {
      const next = await runTurn(conversation, text, {
        client,
        tools: sendTools,
        cwd,
        onDelta: (delta) => setStreamingText((prev) => (prev ?? "") + delta),
        handleToolCall,
        onRateLimited: (waitMs) => setRateLimitNotice(`Limite de débit atteinte — nouvelle tentative dans ${Math.ceil(waitMs / 1000)}s…`),
      });
      setConversation(next);
      // Informationnel uniquement (ex: notification, son) — sa décision n'est pas consommée, le tour est déjà terminé.
      void runHooks(hooks, "Stop", undefined, undefined, cwd);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setStreamingText(null);
      setRunningTool(null);
      setRateLimitNotice(null);
      setBusy(false);
    }
  }

  return (
    <Box flexDirection="column" padding={1}>
      <Box justifyContent="space-between">
        <Text dimColor>
          TokCode — {conversation.model} — Ctrl+C pour quitter — /model &lt;id&gt; pour changer de modèle
        </Text>
        <StatusBar status={rateLimitStatus} />
      </Box>
      <Box marginTop={1} marginBottom={1}>
        <MessageList messages={conversation.messages} streamingText={busy ? streamingText : null} />
      </Box>
      {runningTool && (
        <Box marginBottom={1}>
          <Text color="magenta">🔧 Exécution de {runningTool}…</Text>
        </Box>
      )}
      {rateLimitNotice && (
        <Box marginBottom={1}>
          <Text color="yellow">{rateLimitNotice}</Text>
        </Box>
      )}
      {notice && (
        <Box marginBottom={1}>
          <Text color="cyan">{notice}</Text>
        </Box>
      )}
      {error && (
        <Box marginBottom={1}>
          <Text color="red">Erreur : {error}</Text>
        </Box>
      )}
      {pendingToolConfirm ? (
        <ConfirmPrompt
          message={`"${pendingToolConfirm.modelId}" ne supporte pas les appels d'outils — TokCode ne pourra pas utiliser Bash/Read/Write/etc. Continuer en mode conversation seule ?`}
          onChoice={(confirmed) => {
            pendingToolConfirm.resolve(confirmed);
            setPendingToolConfirm(null);
          }}
        />
      ) : pendingPermission ? (
        <PermissionPrompt toolName={pendingPermission.tool.name} detail={pendingPermission.detail} onChoice={handlePermissionChoice} />
      ) : (
        <InputBox onSubmit={handleSubmit} disabled={busy} />
      )}
    </Box>
  );
}

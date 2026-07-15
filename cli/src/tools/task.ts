import { z } from "zod";
import type { ToolDefinition } from "./types.js";
import type { ToolRegistry } from "./registry.js";
import { toolsToApiFormat } from "./registry.js";
import type { AgentDefinition } from "./agent-definitions.js";
import { createConversation } from "../core/conversation.js";
import { runTurn } from "../core/loop.js";
import { createToolCallHandler, type PermissionAsker } from "../core/tool-runner.js";
import type { ApiClient } from "../api/client.js";
import type { PermissionMode } from "../permissions/engine.js";
import type { HooksConfig } from "../config/schema.js";

const inputSchema = z.object({
  description: z.string().min(1),
  prompt: z.string().min(1),
  subagent_type: z.string().optional(),
});

/** Sous-ensemble générique par défaut quand aucun `.tokcode/agents/<type>.md` n'est déclaré : lecture seule uniquement. */
const DEFAULT_SUBAGENT_TOOLS = ["Read", "Glob", "Grep"];

export type TaskToolDeps = {
  client: ApiClient;
  /** Modèle par défaut du sous-agent (hérité du modèle courant du parent, sauf override par .tokcode/agents/<type>.md). */
  model: string;
  permissionMode: PermissionMode;
  /** Même mécanisme que les appels d'outils du parent — les prompts de permission du sous-agent passent par la même UI. */
  askPermission: PermissionAsker;
  /** Registre complet du parent, SANS le tool Task lui-même (voir registry.ts) — d'où sont filtrés les sous-ensembles de sous-agent. */
  fullRegistry: ToolRegistry;
  agentDefinitions: Map<string, AgentDefinition>;
  cwd: string;
  hooks?: HooksConfig | null;
};

/**
 * Outil Task : un sous-agent n'est pas un nouveau modèle d'exécution — c'est
 * un rappel récursif de core/loop.ts avec un sous-ensemble d'outils
 * restreint et une conversation neuve. Le sous-ensemble ne contient jamais
 * "Task" (filtré explicitement) : garde-fou structurel contre les
 * sous-agents-de-sous-agents, pas une vérification à l'exécution.
 */
export function createTaskTool(deps: TaskToolDeps): ToolDefinition {
  return {
    name: "Task",
    description:
      "Délègue une sous-tâche à un sous-agent avec un accès restreint aux outils (utile pour une recherche ou une sous-tâche encapsulée sans polluer la conversation principale).",
    inputSchema: {
      type: "object",
      properties: {
        description: { type: "string", description: "Courte description de la tâche (3-5 mots)." },
        prompt: { type: "string", description: "Instructions complètes et autonomes pour le sous-agent." },
        subagent_type: {
          type: "string",
          description: "Type de sous-agent déclaré dans .tokcode/agents/ (sinon : générique lecture seule Read/Glob/Grep).",
        },
      },
      required: ["description", "prompt"],
      additionalProperties: false,
    },
    // Le tool Task lui-même ne mute rien directement — chaque appel d'outil
    // du sous-agent repasse par le même moteur de permission (askPermission)
    // avant exécution, jamais de bypass.
    mutatesFilesystem: false,
    mutatesSystem: false,
    async execute(rawInput) {
      const input = inputSchema.parse(rawInput);

      const agentDef = input.subagent_type ? deps.agentDefinitions.get(input.subagent_type) : undefined;
      if (input.subagent_type && !agentDef) {
        return {
          output: `Type de sous-agent inconnu : "${input.subagent_type}". Disponibles : ${[...deps.agentDefinitions.keys()].join(", ") || "(aucun déclaré, seul le générique lecture seule est utilisable sans subagent_type)"}`,
          isError: true,
        };
      }

      const allowedToolNames = agentDef?.tools ?? DEFAULT_SUBAGENT_TOOLS;
      const restrictedRegistry: ToolRegistry = new Map(
        [...deps.fullRegistry.entries()].filter(([name]) => name !== "Task" && allowedToolNames.includes(name)),
      );

      const handleToolCall = createToolCallHandler({
        registry: restrictedRegistry,
        cwd: deps.cwd,
        permissionMode: deps.permissionMode,
        askPermission: deps.askPermission,
        hooks: deps.hooks,
      });

      const model = agentDef?.model ?? deps.model;
      const conversation = createConversation(model, agentDef?.systemPrompt);

      const finalState = await runTurn(conversation, input.prompt, {
        client: deps.client,
        tools: toolsToApiFormat(restrictedRegistry),
        cwd: deps.cwd,
        handleToolCall,
      });

      const lastAssistant = [...finalState.messages].reverse().find((m) => m.role === "assistant");
      const text = lastAssistant && lastAssistant.role === "assistant" ? lastAssistant.content : null;
      return { output: text ?? "(le sous-agent n'a produit aucun texte final)" };
    },
  };
}

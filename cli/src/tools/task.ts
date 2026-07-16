import { z } from "zod";
import type { ToolDefinition } from "./types.js";
import type { ApiClient } from "../api/client.js";
import type { HooksConfig } from "../config/schema.js";
import type { SkillIndexEntry } from "./skill.js";
import { BUILTIN_AGENTS, buildPromptAgent, type AgentConfig } from "../agent/agent.js";
import { runPrompt } from "../session/prompt.js";
import { addUserMessage, createSession, getSession } from "../session/session.js";

const inputSchema = z.object({
  description: z.string().min(1),
  prompt: z.string().min(1),
  subagent_type: z.string().optional(),
});

export type TaskToolDeps = {
  client: ApiClient;
  /** Modèle par défaut hérité du parent (sauf override par la config du sous-agent). */
  model: string;
  /** Registre complet du parent, SANS l'outil Task (filtré ici pour empêcher les sous-agents récursifs). */
  tools: ToolDefinition[];
  agents: Map<string, AgentConfig>;
  skills: SkillIndexEntry[];
  instructions?: string;
  hooks?: HooksConfig | null;
};

/**
 * Outil Task : délègue une sous-tâche à un sous-agent. Un sous-agent n'est pas
 * un moteur d'exécution différent — c'est une **session enfant** pilotée par la
 * même boucle `runPrompt`, avec un agent restreint. Ses événements passent sur
 * le même bus (l'UI peut suivre sa progression), et son texte final est renvoyé
 * comme résultat de l'outil. L'outil Task est retiré du registre du sous-agent :
 * garde-fou structurel contre les sous-agents de sous-agents.
 */
export function createTaskTool(deps: TaskToolDeps): ToolDefinition {
  return {
    name: "Task",
    description:
      "Délègue une sous-tâche à un sous-agent isolé (recherche, sous-tâche encapsulée) sans polluer la conversation principale.",
    inputSchema: {
      type: "object",
      properties: {
        description: { type: "string", description: "Courte description de la tâche (3-5 mots)." },
        prompt: { type: "string", description: "Instructions complètes et autonomes pour le sous-agent." },
        subagent_type: {
          type: "string",
          description: "Nom d'un agent déclaré (mode subagent/all) — sinon l'agent build par défaut.",
        },
      },
      required: ["description", "prompt"],
      additionalProperties: false,
    },
    mutatesFilesystem: false,
    mutatesSystem: false,
    async execute(rawInput, ctx) {
      const input = inputSchema.parse(rawInput);

      let config: AgentConfig | undefined;
      if (input.subagent_type) {
        config = deps.agents.get(input.subagent_type);
        if (!config || config.mode === "primary") {
          const available = [...deps.agents.values()].filter((a) => a.mode !== "primary").map((a) => a.name);
          return {
            output: `Sous-agent inconnu : "${input.subagent_type}". Disponibles : ${available.join(", ") || "(aucun déclaré — omets subagent_type pour l'agent build par défaut)"}`,
            isError: true,
          };
        }
      }
      config ??= BUILTIN_AGENTS.build;

      const agent = buildPromptAgent({
        config,
        model: config.model ?? deps.model,
        tools: deps.tools.filter((t) => t.name !== "Task"),
        skills: deps.skills,
        instructions: deps.instructions,
      });

      const info = await createSession(ctx.cwd, `Task : ${input.description}`);
      const data = await getSession(ctx.cwd, info.id);
      if (!data) return { output: "Impossible de créer la session du sous-agent.", isError: true };

      addUserMessage(data, [{ type: "text", text: input.prompt }]);
      await runPrompt(data, input.prompt, { client: deps.client, agent, hooks: deps.hooks });

      const lastAssistant = [...data.messages].reverse().find((m) => m.info.role === "assistant");
      const text = lastAssistant?.parts
        .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
        .map((p) => p.text)
        .join("")
        .trim();
      return { output: text || "(le sous-agent n'a produit aucun texte final)", title: input.description };
    },
  };
}

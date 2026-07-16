import type { ToolDefinition } from "../tools/types.js";
import type { PermissionDecision } from "../permission/permission.js";
import type { PromptAgent } from "../session/prompt.js";
import type { SkillIndexEntry } from "../tools/skill.js";

export type PermissionValue = "allow" | "ask" | "deny";

/** Politique de permission par catégorie d'outil (fidèle à la forme d'opencode). */
export type PermissionConfig = {
  edit?: PermissionValue;
  bash?: PermissionValue;
  webfetch?: PermissionValue;
};

/** Déclaration d'un agent (built-in ou markdown `.tokcode/agent/*.md`). */
export type AgentConfig = {
  name: string;
  description: string;
  /** primary = sélectionnable comme agent principal ; subagent = uniquement via l'outil Task ; all = les deux. */
  mode: "primary" | "subagent" | "all";
  /** Lecture seule : les outils mutants ne sont même pas exposés au modèle. */
  readonly: boolean;
  model?: string;
  temperature?: number;
  /** Filtre d'outils : un outil à `false` est retiré, tout le reste est gardé. */
  tools?: Record<string, boolean>;
  permission?: PermissionConfig;
  /** Instructions supplémentaires ajoutées au prompt système. */
  prompt?: string;
};

/**
 * Deux agents primaires natifs, comme opencode :
 * - `build` : tous les outils, les mutations demandent l'autorisation.
 * - `plan`  : lecture seule — les outils mutants (Write/Edit/Bash) ne sont pas
 *   exposés du tout, l'agent ne peut donc rien modifier même s'il essaie.
 */
export const BUILTIN_AGENTS: Record<string, AgentConfig> = {
  build: {
    name: "build",
    description: "Agent principal — lit, écrit, exécute. Les mutations demandent l'autorisation.",
    mode: "primary",
    readonly: false,
    permission: { edit: "ask", bash: "ask", webfetch: "allow" },
  },
  plan: {
    name: "plan",
    description: "Agent en lecture seule — analyse et propose un plan sans rien modifier.",
    mode: "primary",
    readonly: true,
    permission: { edit: "deny", bash: "deny", webfetch: "allow" },
  },
};

const BASE_PROMPT = `Tu es TokCode, un agent de code en ligne de commande propulsé par TokRouter — n'importe quel modèle, un seul système de crédits.
Tu disposes d'outils pour lire/écrire des fichiers et exécuter des commandes shell dans le répertoire de travail courant.
Accomplis les tâches de code demandées de façon précise, sûre et concise. Préfère de petits changements ciblés et vérifiables.`;

const PLAN_NOTICE = `\n\nTu es en MODE PLAN (lecture seule) : tu ne peux pas modifier de fichiers ni exécuter de commandes mutantes. Analyse le code et propose un plan d'action clair ; l'utilisateur basculera en mode build pour l'exécuter.`;

/** Classe un outil pour lui appliquer la bonne politique de permission. */
function toolCategory(tool: ToolDefinition): "read" | "edit" | "bash" | "webfetch" {
  if (tool.name === "WebFetch") return "webfetch";
  if (tool.mutatesSystem) return "bash"; // Bash + outils MCP non annotés read-only
  if (tool.mutatesFilesystem) return "edit"; // Write, Edit
  return "read";
}

/** Pure : décide allow/ask/deny pour un outil selon la politique de l'agent. */
export function resolvePermission(config: PermissionConfig | undefined, tool: ToolDefinition): PermissionDecision {
  const category = toolCategory(tool);
  if (category === "read") return "allow";
  const value = config?.[category];
  return value ?? "ask";
}

export type BuildAgentInput = {
  config: AgentConfig;
  /** Modèle effectif (override CLI > config agent > défaut de session). */
  model: string;
  /** Registre complet des outils disponibles (natifs + MCP + Task + Skill). */
  tools: ToolDefinition[];
  skills: SkillIndexEntry[];
  /** Contenu concaténé des fichiers d'instructions (AGENTS.md, etc.). */
  instructions?: string;
};

/** Assemble un PromptAgent prêt pour la boucle : outils filtrés, prompt système, politique de permission. */
export function buildPromptAgent(input: BuildAgentInput): PromptAgent {
  const { config } = input;

  const tools = input.tools.filter((tool) => {
    if (config.readonly && (tool.mutatesFilesystem || tool.mutatesSystem)) return false;
    if (config.tools && config.tools[tool.name] === false) return false;
    return true;
  });

  return {
    name: config.name,
    model: config.model ?? input.model,
    temperature: config.temperature,
    tools,
    systemPrompt: buildSystemPrompt(config, input.skills, input.instructions),
    permissionFor: (tool) => resolvePermission(config.permission, tool),
  };
}

/** Prompt système = base + notice mode plan + skills (index seulement) + instructions projet + prompt de l'agent. */
export function buildSystemPrompt(config: AgentConfig, skills: SkillIndexEntry[], instructions?: string): string {
  let prompt = BASE_PROMPT;
  if (config.readonly) prompt += PLAN_NOTICE;
  if (skills.length > 0) {
    const list = skills.map((s) => `- ${s.name} : ${s.description}`).join("\n");
    prompt += `\n\nSkills disponibles (utilise l'outil Skill pour charger les instructions complètes par nom exact) :\n${list}`;
  }
  if (instructions && instructions.trim()) {
    prompt += `\n\n# Instructions du projet\n\n${instructions.trim()}`;
  }
  if (config.prompt && config.prompt.trim()) {
    prompt += `\n\n${config.prompt.trim()}`;
  }
  return prompt;
}

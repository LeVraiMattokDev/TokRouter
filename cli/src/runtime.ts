import { homedir } from "node:os";
import { ApiClient, TokRouterApiError } from "./api/client.js";
import { fetchCatalog, type CatalogEntry } from "./api/catalog.js";
import { checkModelToolSupport } from "./core/model-gate.js";
import { loadTokcodeConfig, loadInstructions, type AgentOverride, type TokcodeConfig } from "./config/config.js";
import { loadConfig } from "./config/load.js";
import type { HooksConfig } from "./config/schema.js";
import { BUILTIN_AGENTS, buildPromptAgent, type AgentConfig } from "./agent/agent.js";
import { loadMarkdownAgents } from "./agent/load.js";
import { nativeTools } from "./tools/registry.js";
import { createTaskTool } from "./tools/task.js";
import { loadSkillIndex, type SkillIndexEntry } from "./tools/skill.js";
import type { ToolDefinition } from "./tools/types.js";
import { loadMcpConfig } from "./mcp/config.js";
import { loadMcpTools } from "./mcp/client.js";
import type { PromptAgent } from "./session/prompt.js";

/** Applique un override tokcode.json sur une config d'agent (le champ défini gagne). */
function applyOverride(base: AgentConfig, override: AgentOverride | undefined): AgentConfig {
  if (!override) return base;
  return {
    ...base,
    ...override,
    permission: { ...base.permission, ...override.permission },
    tools: override.tools ?? base.tools,
  };
}

/**
 * Assemble la table des agents : built-ins (build/plan) d'abord — avec la
 * politique de permission globale de tokcode.json comme base — puis les agents
 * markdown, puis les overrides `agent.<nom>` de tokcode.json (les plus forts).
 */
function assembleAgents(config: TokcodeConfig, markdown: Map<string, AgentConfig>): Map<string, AgentConfig> {
  const agents = new Map<string, AgentConfig>();
  for (const builtin of Object.values(BUILTIN_AGENTS)) {
    agents.set(builtin.name, {
      ...builtin,
      permission: { ...config.permission, ...builtin.permission },
    });
  }
  for (const [name, agent] of markdown) agents.set(name, agent);
  for (const [name, override] of Object.entries(config.agent ?? {})) {
    const base = agents.get(name) ?? { name, description: "(agent personnalisé)", mode: "all", readonly: false, permission: config.permission };
    agents.set(name, applyOverride(base, override));
  }
  return agents;
}

export type Runtime = {
  client: ApiClient;
  cwd: string;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  catalog: CatalogEntry[];
  config: TokcodeConfig;
  agents: Map<string, AgentConfig>;
  tools: ToolDefinition[];
  skills: SkillIndexEntry[];
  instructions: string;
  hooks: HooksConfig | null;
  /** Construit l'agent prêt-à-l'emploi pour un nom + modèle donnés. */
  resolveAgent: (name: string, model?: string) => PromptAgent;
  /** Le modèle supporte-t-il le tool-calling ? (pour décider d'omettre les outils). */
  supportsTools: (model: string) => boolean;
  /** Ferme les connexions MCP (sous-process stdio) — à appeler avant de quitter. */
  close: () => Promise<void>;
};

export type CreateRuntimeOptions = {
  apiKey: string;
  baseUrl: string;
  defaultModel: string;
  cwd?: string;
  hooks?: HooksConfig | null;
};

async function loadCatalogSafely(client: ApiClient): Promise<CatalogEntry[]> {
  try {
    return await fetchCatalog(client);
  } catch (err) {
    const detail = err instanceof TokRouterApiError ? err.message : err instanceof Error ? err.message : String(err);
    console.error(`Avertissement : catalogue de modèles indisponible (${detail}) — contrôle de capacité outils désactivé.`);
    return [];
  }
}

/** Assemble tout le contexte d'exécution une fois : client, catalogue, agents, outils (natifs + MCP + Task). */
export async function createRuntime(opts: CreateRuntimeOptions): Promise<Runtime> {
  const cwd = opts.cwd ?? process.cwd();
  const home = homedir();
  const client = new ApiClient({ apiKey: opts.apiKey, baseUrl: opts.baseUrl });

  const [config, skills, markdownAgents, mcpServers, catalog] = await Promise.all([
    loadTokcodeConfig(cwd),
    loadSkillIndex(cwd, home),
    loadMarkdownAgents(cwd, home),
    loadMcpConfig(cwd),
    loadCatalogSafely(client),
  ]);
  const instructions = await loadInstructions(cwd, config);
  const agents = assembleAgents(config, markdownAgents);

  let mcpTools: ToolDefinition[] = [];
  let closeMcp = async () => {};
  if (Object.keys(mcpServers).length > 0) {
    const session = await loadMcpTools(mcpServers);
    mcpTools = session.tools;
    closeMcp = session.close;
  }

  const defaultModel = config.model ?? opts.defaultModel;
  const baseTools = [...nativeTools(skills), ...mcpTools];
  const taskTool = createTaskTool({
    client,
    model: defaultModel,
    tools: baseTools,
    agents,
    skills,
    instructions,
    hooks: opts.hooks ?? null,
  });
  const tools = [...baseTools, taskTool];

  return {
    client,
    cwd,
    baseUrl: opts.baseUrl,
    apiKey: opts.apiKey,
    defaultModel,
    catalog,
    config,
    agents,
    tools,
    skills,
    instructions,
    hooks: opts.hooks ?? null,
    resolveAgent(name, model) {
      const agentConfig = agents.get(name) ?? BUILTIN_AGENTS.build;
      return buildPromptAgent({
        config: agentConfig,
        model: model ?? agentConfig.model ?? defaultModel,
        tools,
        skills,
        instructions,
      });
    },
    supportsTools(model) {
      return checkModelToolSupport(model, catalog, true).kind !== "no-tool-support";
    },
    close: closeMcp,
  };
}

/** Résout la config d'authentification (clé + base URL + hooks) depuis l'environnement et les fichiers. */
export async function resolveAuth(cwd: string = process.cwd()): Promise<{
  apiKey: string | null;
  baseUrl: string;
  defaultModel: string | null;
  hooks: HooksConfig | null;
}> {
  const resolved = await loadConfig(cwd);
  return { apiKey: resolved.apiKey, baseUrl: resolved.baseUrl, defaultModel: resolved.defaultModel, hooks: resolved.hooks };
}

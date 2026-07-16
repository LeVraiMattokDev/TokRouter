import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import matter from "gray-matter";
import type { AgentConfig, PermissionConfig, PermissionValue } from "./agent.js";

function parsePermissionValue(value: unknown): PermissionValue | undefined {
  return value === "allow" || value === "ask" || value === "deny" ? value : undefined;
}

function parsePermission(value: unknown): PermissionConfig | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const out: PermissionConfig = {};
  const edit = parsePermissionValue(record.edit);
  const bash = parsePermissionValue(record.bash);
  const webfetch = parsePermissionValue(record.webfetch);
  if (edit) out.edit = edit;
  if (bash) out.bash = bash;
  if (webfetch) out.webfetch = webfetch;
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseTools(value: unknown): Record<string, boolean> | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === "boolean") out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Pure : transforme le frontmatter + corps d'un fichier markdown en AgentConfig. */
export function parseAgentMarkdown(name: string, raw: string): AgentConfig {
  const parsed = matter(raw);
  const data = parsed.data as Record<string, unknown>;
  const mode = data.mode === "primary" || data.mode === "subagent" || data.mode === "all" ? data.mode : "all";
  return {
    name: typeof data.name === "string" ? data.name : name,
    description: typeof data.description === "string" ? data.description : "(agent personnalisé)",
    mode,
    readonly: data.readonly === true,
    model: typeof data.model === "string" ? data.model : undefined,
    temperature: typeof data.temperature === "number" ? data.temperature : undefined,
    tools: parseTools(data.tools),
    permission: parsePermission(data.permission),
    prompt: parsed.content.trim() || undefined,
  };
}

async function scanDir(dir: string): Promise<AgentConfig[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const agents: AgentConfig[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".md")) continue;
    try {
      const raw = await readFile(join(dir, entry), "utf8");
      agents.push(parseAgentMarkdown(entry.slice(0, -3), raw));
    } catch {
      // Fichier illisible ou frontmatter malformé — ignoré, jamais un crash du chargement des autres.
    }
  }
  return agents;
}

/**
 * Charge les agents markdown des dossiers `.tokcode/agent` (et l'alias
 * `.tokcode/agents`), utilisateur puis projet — le projet gagne à nom égal.
 */
export async function loadMarkdownAgents(cwd: string, homeDir: string): Promise<Map<string, AgentConfig>> {
  const dirs = [
    join(homeDir, ".tokcode", "agent"),
    join(homeDir, ".tokcode", "agents"),
    join(cwd, ".tokcode", "agent"),
    join(cwd, ".tokcode", "agents"),
  ];
  const map = new Map<string, AgentConfig>();
  for (const dir of dirs) {
    for (const agent of await scanDir(dir)) map.set(agent.name, agent);
  }
  return map;
}

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import matter from "gray-matter";

export type AgentDefinition = {
  name: string;
  description: string;
  /** Sous-ensemble d'outils autorisés pour ce type de sous-agent — undefined = défaut générique lecture seule (voir tools/task.ts). */
  tools?: string[];
  /** Modèle à utiliser pour ce sous-agent — undefined = hérite du modèle courant du parent. */
  model?: string;
  systemPrompt: string;
};

function parseTools(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === "string");
  if (typeof value === "string") return value.split(",").map((s) => s.trim()).filter(Boolean);
  return undefined;
}

async function scanAgentsDir(dir: string): Promise<AgentDefinition[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }

  const agents: AgentDefinition[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".md")) continue;
    try {
      const raw = await readFile(join(dir, entry), "utf8");
      const parsed = matter(raw);
      const name = typeof parsed.data.name === "string" ? parsed.data.name : entry.slice(0, -3);
      agents.push({
        name,
        description: typeof parsed.data.description === "string" ? parsed.data.description : "(pas de description)",
        tools: parseTools(parsed.data.tools),
        model: typeof parsed.data.model === "string" ? parsed.data.model : undefined,
        systemPrompt: parsed.content.trim(),
      });
    } catch {
      // Fichier illisible ou frontmatter malformé — ignoré, jamais un crash du chargement des autres définitions.
    }
  }
  return agents;
}

/** Définitions projet prioritaires sur les définitions utilisateur du même nom. */
export async function loadAgentDefinitions(cwd: string, homeDir: string): Promise<Map<string, AgentDefinition>> {
  const [userAgents, projectAgents] = await Promise.all([
    scanAgentsDir(join(homeDir, ".tokcode", "agents")),
    scanAgentsDir(join(cwd, ".tokcode", "agents")),
  ]);
  const map = new Map<string, AgentDefinition>();
  for (const agent of userAgents) map.set(agent.name, agent);
  for (const agent of projectAgents) map.set(agent.name, agent);
  return map;
}

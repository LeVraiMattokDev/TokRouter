import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

export type SkillIndexEntry = { name: string; description: string; path: string };

async function scanSkillsDir(dir: string): Promise<SkillIndexEntry[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }

  const skills: SkillIndexEntry[] = [];
  for (const entry of entries) {
    const skillPath = join(dir, entry, "SKILL.md");
    try {
      const raw = await readFile(skillPath, "utf8");
      const parsed = matter(raw);
      const name = typeof parsed.data.name === "string" ? parsed.data.name : entry;
      const description = typeof parsed.data.description === "string" ? parsed.data.description : "(pas de description)";
      skills.push({ name, description, path: skillPath });
    } catch {
      // Pas un dossier de skill valide (pas de SKILL.md, frontmatter
      // malformé) — ignoré, jamais un crash du chargement des autres skills.
    }
  }
  return skills;
}

/** Skills projet prioritaires sur les skills utilisateur du même nom. */
export async function loadSkillIndex(cwd: string, homeDir: string): Promise<SkillIndexEntry[]> {
  const [userSkills, projectSkills] = await Promise.all([
    scanSkillsDir(join(homeDir, ".tokcode", "skills")),
    scanSkillsDir(join(cwd, ".tokcode", "skills")),
  ]);
  const byName = new Map<string, SkillIndexEntry>();
  for (const skill of userSkills) byName.set(skill.name, skill);
  for (const skill of projectSkills) byName.set(skill.name, skill);
  return [...byName.values()];
}

const inputSchema = z.object({ name: z.string().min(1) });

/**
 * Outil de divulgation progressive : seuls nom+description de chaque skill
 * apparaissent dans le prompt système / la description de cet outil — le
 * corps complet n'est lu que sur cet appel, avec le nom exact. Chaque token
 * du prompt système est facturé, donc ne jamais y mettre le corps complet
 * des skills par défaut.
 */
export function createSkillTool(index: SkillIndexEntry[]): ToolDefinition {
  const listForDescription =
    index.length > 0 ? index.map((s) => `${s.name} — ${s.description}`).join(" ; ") : "(aucun skill disponible)";

  return {
    name: "Skill",
    description: `Charge les instructions complètes d'un skill par son nom exact. Skills disponibles : ${listForDescription}`,
    inputSchema: {
      type: "object",
      properties: { name: { type: "string", description: "Nom exact du skill à charger." } },
      required: ["name"],
      additionalProperties: false,
    },
    mutatesFilesystem: false,
    mutatesSystem: false,
    async execute(rawInput) {
      const input = inputSchema.parse(rawInput);
      const entry = index.find((s) => s.name === input.name);
      if (!entry) {
        return {
          output: `Skill inconnu : "${input.name}". Disponibles : ${index.map((s) => s.name).join(", ") || "(aucun)"}`,
          isError: true,
        };
      }
      try {
        const raw = await readFile(entry.path, "utf8");
        return { output: matter(raw).content.trim() };
      } catch (err) {
        return {
          output: `Impossible de charger le skill "${input.name}" : ${err instanceof Error ? err.message : String(err)}`,
          isError: true,
        };
      }
    },
  };
}

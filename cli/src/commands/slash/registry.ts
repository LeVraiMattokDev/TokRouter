import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import matter from "gray-matter";

export type SlashCommand = {
  name: string;
  description: string;
  argumentHint?: string;
  template: string;
  source: "user" | "project";
};

async function scanCommandsDir(dir: string, source: "user" | "project"): Promise<SlashCommand[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }

  const commands: SlashCommand[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".md")) continue;
    try {
      const raw = await readFile(join(dir, entry), "utf8");
      const parsed = matter(raw);
      commands.push({
        name: entry.slice(0, -3),
        description: typeof parsed.data.description === "string" ? parsed.data.description : "(pas de description)",
        argumentHint: typeof parsed.data["argument-hint"] === "string" ? parsed.data["argument-hint"] : undefined,
        template: parsed.content.trim(),
        source,
      });
    } catch {
      // Fichier illisible ou frontmatter YAML malformé : cette commande est
      // ignorée, mais ça ne doit jamais faire planter le chargement des autres.
    }
  }
  return commands;
}

/** Commandes projet prioritaires sur les commandes utilisateur du même nom (le plus spécifique gagne, comme la config). */
export async function loadSlashCommands(cwd: string, homeDir: string): Promise<Map<string, SlashCommand>> {
  const [userCommands, projectCommands] = await Promise.all([
    scanCommandsDir(join(homeDir, ".tokcode", "commands"), "user"),
    scanCommandsDir(join(cwd, ".tokcode", "commands"), "project"),
  ]);
  const map = new Map<string, SlashCommand>();
  for (const cmd of userCommands) map.set(cmd.name, cmd);
  for (const cmd of projectCommands) map.set(cmd.name, cmd);
  return map;
}

/**
 * Pure : substitue $ARGUMENTS (chaîne complète) et $1/$2/... (arguments
 * positionnels séparés par des espaces) dans le template. Un $N sans
 * argument correspondant reste tel quel plutôt que de disparaître en
 * silence. Un seul passage regex — jamais de remplacement en chaîne qui
 * corromprait $10 en remplaçant d'abord $1.
 */
export function expandSlashCommand(command: SlashCommand, args: string): string {
  const positional = args.split(/\s+/).filter(Boolean);
  return command.template.replace(/\$(ARGUMENTS|\d+)/g, (match, token: string) => {
    if (token === "ARGUMENTS") return args;
    const value = positional[Number(token) - 1];
    return value ?? match;
  });
}

export function parseSlashInvocation(text: string): { name: string; args: string } | null {
  const match = /^\/(\S+)\s*(.*)$/s.exec(text);
  if (!match) return null;
  return { name: match[1], args: match[2] ?? "" };
}

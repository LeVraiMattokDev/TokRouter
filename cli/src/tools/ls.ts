import { readdir, stat } from "node:fs/promises";
import { resolve as resolvePath } from "node:path";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({ path: z.string().optional() });

const MAX_ENTRIES = 500;

export const lsTool: ToolDefinition = {
  name: "List",
  description: "Liste le contenu d'un répertoire (fichiers et sous-dossiers, un par ligne).",
  inputSchema: {
    type: "object",
    properties: { path: { type: "string", description: "Répertoire à lister (défaut : répertoire courant)." } },
    required: [],
    additionalProperties: false,
  },
  mutatesFilesystem: false,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const dir = input.path ? resolvePath(ctx.cwd, input.path) : ctx.cwd;
    let entries: string[];
    try {
      entries = await readdir(dir);
    } catch (err) {
      return { output: `Impossible de lister ${input.path ?? "."} : ${err instanceof Error ? err.message : String(err)}`, isError: true };
    }
    const rows: string[] = [];
    for (const entry of entries.slice(0, MAX_ENTRIES)) {
      let suffix = "";
      try {
        if ((await stat(resolvePath(dir, entry))).isDirectory()) suffix = "/";
      } catch {
        // entrée illisible (lien cassé, permission) — listée sans suffixe.
      }
      rows.push(`${entry}${suffix}`);
    }
    return { output: rows.sort().join("\n") || "(répertoire vide)", title: input.path ?? "." };
  },
};

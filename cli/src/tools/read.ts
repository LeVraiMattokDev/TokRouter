import { readFile } from "node:fs/promises";
import { resolve as resolvePath } from "node:path";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({
  file_path: z.string().min(1),
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().positive().max(5000).optional(),
});

export const readTool: ToolDefinition = {
  name: "Read",
  description: "Lit le contenu d'un fichier avec numéros de ligne. Peut lire une plage de lignes pour les gros fichiers.",
  inputSchema: {
    type: "object",
    properties: {
      file_path: { type: "string", description: "Chemin absolu ou relatif au fichier." },
      offset: { type: "number", description: "Ligne de départ, 0-indexée." },
      limit: { type: "number", description: "Nombre maximal de lignes à lire (défaut 2000)." },
    },
    required: ["file_path"],
    additionalProperties: false,
  },
  mutatesFilesystem: false,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const path = resolvePath(ctx.cwd, input.file_path);

    let content: string;
    try {
      content = await readFile(path, "utf8");
    } catch (err) {
      return {
        output: `Impossible de lire ${input.file_path} : ${err instanceof Error ? err.message : String(err)}`,
        isError: true,
      };
    }

    const lines = content.split("\n");
    const offset = input.offset ?? 0;
    const limit = input.limit ?? 2000;
    const selected = lines.slice(offset, offset + limit);
    const numbered = selected.map((line, i) => `${offset + i + 1}\t${line}`).join("\n");
    return { output: numbered || "(fichier vide)" };
  },
};

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve as resolvePath } from "node:path";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({
  file_path: z.string().min(1),
  content: z.string(),
});

export const writeTool: ToolDefinition = {
  name: "Write",
  description: "Écrit (ou écrase entièrement) un fichier avec le contenu fourni. Crée les dossiers parents si nécessaire.",
  inputSchema: {
    type: "object",
    properties: {
      file_path: { type: "string", description: "Chemin absolu ou relatif au fichier." },
      content: { type: "string", description: "Contenu complet à écrire." },
    },
    required: ["file_path", "content"],
    additionalProperties: false,
  },
  mutatesFilesystem: true,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const path = resolvePath(ctx.cwd, input.file_path);
    try {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, input.content, "utf8");
      return { output: `Écrit : ${input.file_path} (${input.content.length} caractères)` };
    } catch (err) {
      return {
        output: `Échec de l'écriture de ${input.file_path} : ${err instanceof Error ? err.message : String(err)}`,
        isError: true,
      };
    }
  },
};

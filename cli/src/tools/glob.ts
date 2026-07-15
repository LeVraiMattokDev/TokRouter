import { resolve as resolvePath } from "node:path";
import fg from "fast-glob";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({
  pattern: z.string().min(1),
  path: z.string().optional(),
});

const MAX_RESULTS = 500;
const IGNORE = ["**/node_modules/**", "**/.git/**", "**/dist/**"];

export const globTool: ToolDefinition = {
  name: "Glob",
  description: "Trouve des fichiers par motif glob, ex: 'src/**/*.ts'.",
  inputSchema: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "Motif glob, ex: '**/*.ts'." },
      path: { type: "string", description: "Dossier de recherche (défaut : répertoire courant)." },
    },
    required: ["pattern"],
    additionalProperties: false,
  },
  mutatesFilesystem: false,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const cwd = input.path ? resolvePath(ctx.cwd, input.path) : ctx.cwd;
    const matches = await fg(input.pattern, { cwd, ignore: IGNORE, onlyFiles: true, absolute: true });
    const output = matches.slice(0, MAX_RESULTS).join("\n");
    return { output: output || "(aucun résultat)" };
  },
};

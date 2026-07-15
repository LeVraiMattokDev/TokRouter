import { spawn } from "node:child_process";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({
  command: z.string().min(1),
  timeout_ms: z.number().int().positive().max(600_000).optional(),
});

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_OUTPUT_CHARS = 30_000;

function truncate(text: string): string {
  if (text.length <= MAX_OUTPUT_CHARS) return text;
  return `${text.slice(0, MAX_OUTPUT_CHARS)}\n… (sortie tronquée, ${text.length - MAX_OUTPUT_CHARS} caractères en plus)`;
}

export const bashTool: ToolDefinition = {
  name: "Bash",
  description: "Exécute une commande shell dans le répertoire de travail courant et retourne stdout/stderr.",
  inputSchema: {
    type: "object",
    properties: {
      command: { type: "string", description: "La commande shell à exécuter." },
      timeout_ms: { type: "number", description: "Timeout en millisecondes (défaut 120000, max 600000)." },
    },
    required: ["command"],
    additionalProperties: false,
  },
  mutatesFilesystem: true,
  mutatesSystem: true,
  execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const timeout = input.timeout_ms ?? DEFAULT_TIMEOUT_MS;

    return new Promise((resolve) => {
      const child = spawn(input.command, { shell: true, cwd: ctx.cwd, timeout });

      let stdout = "";
      let stderr = "";
      child.stdout?.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.on("close", (code, signal) => {
        const parts: string[] = [];
        if (stdout) parts.push(stdout);
        if (stderr) parts.push(`[stderr]\n${stderr}`);
        if (signal === "SIGTERM") parts.push(`[commande interrompue après ${timeout}ms de timeout]`);
        const output = truncate(parts.join("\n").trim() || "(aucune sortie)");
        resolve({ output, isError: code !== 0 && code !== null });
      });

      child.on("error", (err) => {
        resolve({ output: `Erreur d'exécution : ${err.message}`, isError: true });
      });
    });
  },
};

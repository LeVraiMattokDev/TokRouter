import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve as resolvePath } from "node:path";
import fg from "fast-glob";
import { z } from "zod";
import type { ToolDefinition } from "./types.js";

const inputSchema = z.object({
  pattern: z.string().min(1),
  path: z.string().optional(),
  glob: z.string().optional(),
});

const MAX_RESULTS = 500;
const IGNORE = ["**/node_modules/**", "**/.git/**", "**/dist/**"];

function hasRipgrep(): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn("rg", ["--version"]);
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

function grepWithRipgrep(pattern: string, cwd: string, searchPath?: string, glob?: string): Promise<string> {
  return new Promise((resolve) => {
    const args = ["--line-number", "--color", "never"];
    if (glob) args.push("--glob", glob);
    args.push(pattern);
    if (searchPath) args.push(searchPath);

    const child = spawn("rg", args, { cwd });
    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on("close", () => resolve(stdout.trim() || "(aucun résultat)"));
    child.on("error", () => resolve("(aucun résultat)"));
  });
}

async function grepWithFallback(pattern: string, cwd: string, searchPath: string | undefined, glob: string | undefined): Promise<string> {
  const searchCwd = searchPath ? resolvePath(cwd, searchPath) : cwd;
  const files = await fg(glob ?? "**/*", { cwd: searchCwd, ignore: IGNORE, onlyFiles: true, absolute: true });

  let regex: RegExp;
  try {
    regex = new RegExp(pattern);
  } catch {
    return `Expression régulière invalide : ${pattern}`;
  }

  const results: string[] = [];
  for (const file of files) {
    if (results.length >= MAX_RESULTS) break;
    let content: string;
    try {
      content = await readFile(file, "utf8");
    } catch {
      continue;
    }
    content.split("\n").forEach((line, i) => {
      if (results.length < MAX_RESULTS && regex.test(line)) results.push(`${file}:${i + 1}:${line}`);
    });
  }
  return results.join("\n") || "(aucun résultat)";
}

export const grepTool: ToolDefinition = {
  name: "Grep",
  description: "Recherche une expression régulière dans les fichiers du projet (utilise ripgrep si disponible sur le système).",
  inputSchema: {
    type: "object",
    properties: {
      pattern: { type: "string", description: "Expression régulière à rechercher." },
      path: { type: "string", description: "Dossier où chercher (défaut : répertoire courant)." },
      glob: { type: "string", description: "Filtre de fichiers, ex: '*.ts'." },
    },
    required: ["pattern"],
    additionalProperties: false,
  },
  mutatesFilesystem: false,
  mutatesSystem: false,
  async execute(rawInput, ctx) {
    const input = inputSchema.parse(rawInput);
    const output = (await hasRipgrep())
      ? await grepWithRipgrep(input.pattern, ctx.cwd, input.path, input.glob)
      : await grepWithFallback(input.pattern, ctx.cwd, input.path, input.glob);
    return { output };
  },
};

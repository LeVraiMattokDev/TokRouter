import { homedir } from "node:os";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import fg from "fast-glob";
import { z } from "zod";

const permissionValueSchema = z.enum(["allow", "ask", "deny"]);
const permissionSchema = z
  .object({
    edit: permissionValueSchema.optional(),
    bash: permissionValueSchema.optional(),
    webfetch: permissionValueSchema.optional(),
  })
  .strict()
  .optional();

const agentOverrideSchema = z
  .object({
    description: z.string().optional(),
    mode: z.enum(["primary", "subagent", "all"]).optional(),
    readonly: z.boolean().optional(),
    model: z.string().optional(),
    temperature: z.number().optional(),
    tools: z.record(z.string(), z.boolean()).optional(),
    permission: permissionSchema,
    prompt: z.string().optional(),
  })
  .strict();

export type AgentOverride = z.infer<typeof agentOverrideSchema>;

/** Contenu de tokcode.json (analogue d'opencode.json) — réglages de comportement, jamais de secret. */
export const tokcodeConfigSchema = z
  .object({
    $schema: z.string().optional(),
    model: z.string().optional(),
    agent: z.record(z.string(), agentOverrideSchema).optional(),
    permission: permissionSchema,
    instructions: z.array(z.string()).optional(),
  })
  .strict();

export type TokcodeConfig = z.infer<typeof tokcodeConfigSchema>;

const GLOBAL_CONFIG_PATH = join(homedir(), ".config", "tokcode", "tokcode.json");

async function readConfigFile(path: string): Promise<TokcodeConfig | null> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    console.error(`Avertissement : ${path} contient du JSON invalide — ignoré.`);
    return null;
  }
  const parsed = tokcodeConfigSchema.safeParse(data);
  if (!parsed.success) {
    console.error(`Avertissement : ${path} ne correspond pas au format attendu (${parsed.error.message}) — ignoré.`);
    return null;
  }
  return parsed.data;
}

/** Fusion pure global←projet : le projet gagne, les maps `agent` sont fusionnées par clé. */
export function mergeConfig(global: TokcodeConfig | null, project: TokcodeConfig | null): TokcodeConfig {
  const out: TokcodeConfig = { ...global, ...project };
  if (global?.agent || project?.agent) {
    out.agent = { ...global?.agent };
    for (const [name, override] of Object.entries(project?.agent ?? {})) {
      out.agent[name] = { ...out.agent[name], ...override };
    }
  }
  if (global?.permission || project?.permission) {
    out.permission = { ...global?.permission, ...project?.permission };
  }
  return out;
}

/** Charge et fusionne tokcode.json global (~/.config/tokcode) et projet (./tokcode.json ou ./.tokcode/tokcode.json). */
export async function loadTokcodeConfig(cwd: string = process.cwd()): Promise<TokcodeConfig> {
  const [global, projectRoot, projectDot] = await Promise.all([
    readConfigFile(GLOBAL_CONFIG_PATH),
    readConfigFile(join(cwd, "tokcode.json")),
    readConfigFile(join(cwd, ".tokcode", "tokcode.json")),
  ]);
  return mergeConfig(global, mergeConfig(projectDot, projectRoot));
}

const DEFAULT_INSTRUCTION_FILES = ["AGENTS.md", ".tokcode/AGENTS.md", "CLAUDE.md"];

/**
 * Lit et concatène les fichiers d'instructions du projet (convention AGENTS.md,
 * plus les motifs déclarés dans `instructions`) — injectés au prompt système
 * pour que l'agent respecte les règles du dépôt.
 */
export async function loadInstructions(cwd: string, config: TokcodeConfig): Promise<string> {
  const patterns = [...DEFAULT_INSTRUCTION_FILES, ...(config.instructions ?? [])];
  const seen = new Set<string>();
  const files: string[] = [];
  for (const pattern of patterns) {
    let matches: string[];
    try {
      matches = await fg(pattern, { cwd, dot: true, absolute: true, onlyFiles: true });
    } catch {
      continue;
    }
    for (const m of matches) {
      if (!seen.has(m)) {
        seen.add(m);
        files.push(m);
      }
    }
  }

  const parts: string[] = [];
  for (const file of files) {
    try {
      const content = (await readFile(file, "utf8")).trim();
      if (content) parts.push(content);
    } catch {
      // fichier disparu entre le glob et la lecture — ignoré.
    }
  }
  return parts.join("\n\n---\n\n");
}

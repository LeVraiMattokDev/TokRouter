import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  DEFAULT_BASE_URL,
  globalConfigSchema,
  projectSettingsSchema,
  type GlobalConfig,
  type HooksConfig,
  type ProjectSettings,
} from "./schema.js";

export class ConfigError extends Error {}

export const GLOBAL_CONFIG_DIR = join(homedir(), ".tokcode");
export const GLOBAL_CONFIG_PATH = join(GLOBAL_CONFIG_DIR, "config.json");

export type ResolvedConfig = {
  apiKey: string | null;
  apiKeySource: "env" | "config" | "none";
  baseUrl: string;
  defaultModel: string | null;
  permissionMode: string | null;
  hooks: HooksConfig | null;
};

/** Fusion pure des trois sources de config, sans aucune I/O — c'est ce qui rend la précédence testable sans fichiers réels. */
export function resolveConfig(inputs: {
  env: { apiKey?: string; baseUrl?: string };
  globalConfig: GlobalConfig | null;
  projectSettings: ProjectSettings | null;
}): ResolvedConfig {
  const { env, globalConfig, projectSettings } = inputs;

  const apiKey = env.apiKey || globalConfig?.apiKey || null;
  const apiKeySource: ResolvedConfig["apiKeySource"] = env.apiKey ? "env" : globalConfig?.apiKey ? "config" : "none";
  const baseUrl = env.baseUrl || globalConfig?.baseUrl || DEFAULT_BASE_URL;
  // Le modèle par défaut du projet a priorité sur celui de la config globale
  // (le plus spécifique gagne, comme la config git locale > globale). Le mode
  // de permission n'existe qu'au niveau projet — jamais dans la config
  // globale, qui ne doit contenir que des réglages liés à l'identité, pas au
  // comportement d'un projet particulier.
  const defaultModel = projectSettings?.defaultModel || globalConfig?.defaultModel || null;
  const permissionMode = projectSettings?.permissionMode || null;
  // Comme permissionMode : les hooks sont un comportement de projet, jamais un réglage global.
  const hooks = projectSettings?.hooks ?? null;

  return { apiKey, apiKeySource, baseUrl, defaultModel, permissionMode, hooks };
}

/** Fusion pure de settings.json (committé) et settings.local.json (gitignored, par dev) — le local gagne clé par clé. */
export function mergeProjectSettings(
  base: ProjectSettings | null,
  local: ProjectSettings | null,
): ProjectSettings | null {
  if (!base && !local) return null;
  return { ...base, ...local };
}

/** Pure : parse le JSON d'un fichier de config ou lève une ConfigError claire — jamais un SyntaxError brut qui ferait crasher le CLI. */
export function parseConfigJson(raw: string, path: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new ConfigError(`${path} contient du JSON invalide — corrigez-le ou supprimez-le.`);
  }
}

async function readJsonFile(path: string): Promise<unknown | null> {
  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "ENOENT") return null;
    throw err;
  }
  return parseConfigJson(raw, path);
}

export async function readGlobalConfig(): Promise<GlobalConfig | null> {
  const data = await readJsonFile(GLOBAL_CONFIG_PATH);
  if (data === null) return null;
  const parsed = globalConfigSchema.safeParse(data);
  if (!parsed.success) {
    throw new ConfigError(`${GLOBAL_CONFIG_PATH} ne correspond pas au format attendu : ${parsed.error.message}`);
  }
  return parsed.data;
}

async function readProjectSettingsFile(path: string): Promise<ProjectSettings | null> {
  const data = await readJsonFile(path);
  if (data === null) return null;
  const parsed = projectSettingsSchema.safeParse(data);
  if (!parsed.success) {
    throw new ConfigError(`${path} ne correspond pas au format attendu : ${parsed.error.message}`);
  }
  return parsed.data;
}

/** Résolution complète : lit l'environnement + les fichiers réels, puis applique la précédence pure de resolveConfig. */
export async function loadConfig(cwd: string = process.cwd()): Promise<ResolvedConfig> {
  const [globalConfig, projectBase, projectLocal] = await Promise.all([
    readGlobalConfig(),
    readProjectSettingsFile(join(cwd, ".tokcode", "settings.json")),
    readProjectSettingsFile(join(cwd, ".tokcode", "settings.local.json")),
  ]);

  return resolveConfig({
    env: {
      apiKey: process.env.TOKROUTER_API_KEY,
      baseUrl: process.env.TOKROUTER_BASE_URL,
    },
    globalConfig,
    projectSettings: mergeProjectSettings(projectBase, projectLocal),
  });
}

/** Écrit ~/.tokcode/config.json avec des permissions 0600 (le fichier contient un secret bearer). */
export async function writeGlobalConfig(config: GlobalConfig): Promise<void> {
  await mkdir(GLOBAL_CONFIG_DIR, { recursive: true });
  await writeFile(GLOBAL_CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
}

import { z } from "zod";

export const DEFAULT_BASE_URL = "https://tokrouter.mattok.ch/api/v1";

/** Contenu de ~/.tokcode/config.json — contient un secret, jamais commité. */
export const globalConfigSchema = z.object({
  apiKey: z.string().optional(),
  defaultModel: z.string().optional(),
  baseUrl: z.string().url().optional(),
});
export type GlobalConfig = z.infer<typeof globalConfigSchema>;

const hookDefinitionSchema = z.object({
  /** Regex sur le nom d'outil — absent = matche tous les outils. */
  matcher: z.string().optional(),
  command: z.string(),
  timeoutMs: z.number().int().positive().optional(),
});
export type HookDefinition = z.infer<typeof hookDefinitionSchema>;

const hooksConfigSchema = z.object({
  PreToolUse: z.array(hookDefinitionSchema).optional(),
  PostToolUse: z.array(hookDefinitionSchema).optional(),
  UserPromptSubmit: z.array(hookDefinitionSchema).optional(),
  Stop: z.array(hookDefinitionSchema).optional(),
});
export type HooksConfig = z.infer<typeof hooksConfigSchema>;
export type HookEvent = keyof HooksConfig;

/**
 * Contenu de .tokcode/settings.json (projet, committable) et
 * .tokcode/settings.local.json (projet, gitignored) — jamais de clé API ici,
 * uniquement des défauts non-secrets.
 */
export const projectSettingsSchema = z.object({
  defaultModel: z.string().optional(),
  permissionMode: z.string().optional(),
  hooks: hooksConfigSchema.optional(),
});
export type ProjectSettings = z.infer<typeof projectSettingsSchema>;

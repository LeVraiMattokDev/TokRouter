import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

const mcpStdioServerSchema = z.object({
  command: z.string(),
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
});
export type McpStdioServerConfig = z.infer<typeof mcpStdioServerSchema>;

const mcpSseServerSchema = z.object({
  url: z.string().url(),
  transport: z.literal("sse"),
});
export type McpSseServerConfig = z.infer<typeof mcpSseServerSchema>;

export type McpServerConfig = McpStdioServerConfig | McpSseServerConfig;

const mcpConfigSchema = z.object({
  mcpServers: z.record(z.string(), z.union([mcpSseServerSchema, mcpStdioServerSchema])).optional(),
});

export function isSseServerConfig(config: McpServerConfig): config is McpSseServerConfig {
  return "transport" in config && config.transport === "sse";
}

/**
 * Lit .mcp.json à la racine du projet (pas dans .tokcode/ — convention
 * Claude Code). Un fichier absent, illisible, ou malformé dégrade
 * proprement vers "aucun serveur déclaré" avec un avertissement — jamais un
 * crash du CLI pour une déclaration MCP cassée.
 */
export async function loadMcpConfig(cwd: string): Promise<Record<string, McpServerConfig>> {
  let raw: string;
  try {
    raw = await readFile(join(cwd, ".mcp.json"), "utf8");
  } catch {
    return {};
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    console.error("Avertissement : .mcp.json contient du JSON invalide — ignoré.");
    return {};
  }

  const parsed = mcpConfigSchema.safeParse(data);
  if (!parsed.success) {
    console.error(`Avertissement : .mcp.json ne correspond pas au format attendu (${parsed.error.message}) — ignoré.`);
    return {};
  }
  return parsed.data.mcpServers ?? {};
}

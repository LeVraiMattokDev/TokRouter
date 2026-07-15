import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import type { ToolDefinition } from "../tools/types.js";
import { isSseServerConfig, type McpServerConfig } from "./config.js";

const CLIENT_INFO = { name: "tokcode", version: "0.1.0" };

type McpToolInfo = {
  name: string;
  description?: string;
  inputSchema: unknown;
  annotations?: { readOnlyHint?: boolean };
};

async function connectServer(name: string, config: McpServerConfig): Promise<Client | null> {
  const client = new Client(CLIENT_INFO);
  try {
    if (isSseServerConfig(config)) {
      await client.connect(new SSEClientTransport(new URL(config.url)));
    } else {
      await client.connect(new StdioClientTransport({ command: config.command, args: config.args, env: config.env }));
    }
    return client;
  } catch (err) {
    console.error(
      `Avertissement : impossible de se connecter au serveur MCP "${name}" (${err instanceof Error ? err.message : String(err)}) — ses outils seront absents.`,
    );
    return null;
  }
}

/**
 * Convertit un outil MCP en ToolDefinition namespacé `mcp__<serveur>__<outil>`
 * (même convention que les outils différés de cet environnement, pour la
 * désambiguïsation). Traité par défaut comme mutant (permission demandée),
 * sauf annotation explicite readOnlyHint du serveur — hypothèse la plus sûre
 * par défaut pour un outil dont on ne contrôle pas le code.
 */
function toToolDefinition(serverName: string, mcpTool: McpToolInfo, client: Client): ToolDefinition {
  const readOnly = mcpTool.annotations?.readOnlyHint === true;
  return {
    name: `mcp__${serverName}__${mcpTool.name}`,
    description: mcpTool.description || `Outil MCP "${mcpTool.name}" du serveur "${serverName}".`,
    inputSchema: mcpTool.inputSchema as ToolDefinition["inputSchema"],
    mutatesFilesystem: !readOnly,
    mutatesSystem: !readOnly,
    async execute(input) {
      const result = await client.callTool({ name: mcpTool.name, arguments: (input ?? {}) as Record<string, unknown> });
      const content = Array.isArray((result as { content?: unknown[] }).content) ? (result as { content: unknown[] }).content : [];
      const text = content
        .map((block) => {
          const b = block as { type?: string; text?: string };
          return b.type === "text" && typeof b.text === "string" ? b.text : `[bloc ${b.type ?? "inconnu"} non affichable]`;
        })
        .join("\n");
      return { output: text || "(aucune sortie)", isError: Boolean((result as { isError?: boolean }).isError) };
    },
  };
}

export type McpSession = {
  tools: ToolDefinition[];
  /** Ferme toutes les connexions (et donc les process stdio enfants) — sans ça, un serveur stdio garde le CLI ouvert indéfiniment après la fin de la conversation. */
  close: () => Promise<void>;
};

/**
 * Se connecte à chaque serveur MCP déclaré et retourne leurs outils comme
 * ToolDefinition prêts à être fusionnés dans le registre principal, plus une
 * fonction close() à appeler avant que le CLI ne se termine. Un serveur qui
 * ne démarre pas ou ne répond pas dégrade proprement (avertissement, ses
 * outils absents) — jamais un crash du démarrage de TokCode pour un seul
 * serveur cassé.
 */
export async function loadMcpTools(servers: Record<string, McpServerConfig>): Promise<McpSession> {
  const tools: ToolDefinition[] = [];
  const clients: Client[] = [];

  for (const [name, config] of Object.entries(servers)) {
    const client = await connectServer(name, config);
    if (!client) continue;
    clients.push(client);

    try {
      const { tools: mcpTools } = await client.listTools();
      for (const mcpTool of mcpTools) {
        tools.push(toToolDefinition(name, mcpTool, client));
      }
    } catch (err) {
      console.error(
        `Avertissement : impossible de lister les outils du serveur MCP "${name}" (${err instanceof Error ? err.message : String(err)}).`,
      );
    }
  }

  return {
    tools,
    close: async () => {
      await Promise.all(clients.map((client) => client.close().catch(() => {})));
    },
  };
}

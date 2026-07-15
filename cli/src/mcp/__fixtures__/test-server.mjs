import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "tokcode-test-fixture", version: "0.0.1" });

server.registerTool(
  "echo",
  {
    description: "Echoes back the given message.",
    inputSchema: { message: z.string() },
    annotations: { readOnlyHint: true },
  },
  async ({ message }) => ({ content: [{ type: "text", text: `echo: ${message}` }] }),
);

server.registerTool(
  "danger",
  {
    description: "A tool with no readOnlyHint annotation — should be treated as mutating by default.",
    inputSchema: { value: z.string() },
  },
  async ({ value }) => ({ content: [{ type: "text", text: `danger: ${value}` }] }),
);

await server.connect(new StdioServerTransport());

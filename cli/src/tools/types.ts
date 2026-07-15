export type JsonSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
};

export type ToolResult = {
  output: string;
  isError?: boolean;
};

export type ToolContext = {
  cwd: string;
};

export type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  /** Mute des fichiers sur disque (Write, Edit, et indirectement Bash). */
  mutatesFilesystem: boolean;
  /** Exécute une commande arbitraire au-delà du système de fichiers (Bash). */
  mutatesSystem: boolean;
  execute: (input: unknown, ctx: ToolContext) => Promise<ToolResult>;
};

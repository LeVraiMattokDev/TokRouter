export type JsonSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
};

export type ToolResult = {
  output: string;
  isError?: boolean;
  /** Titre court et lisible de l'appel (ex: chemin de fichier, commande) — enrichit la part `tool` affichée. */
  title?: string;
  /** Métadonnées structurées optionnelles attachées à la part `tool` (ex: nombre de correspondances, diff). */
  metadata?: Record<string, unknown>;
};

export type ToolContext = {
  cwd: string;
  /** Session/message courants — présents quand l'outil est appelé depuis la boucle d'agent, absents dans les tests unitaires directs. */
  sessionID?: string;
  messageID?: string;
  agent?: string;
  /** Signal d'annulation propagé depuis la session (abort utilisateur) — les outils longs peuvent l'observer. */
  abort?: AbortSignal;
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

import type { ToolDefinition } from "./types.js";
import { previewEditDiff } from "./edit.js";

/** Texte lisible d'un appel d'outil pour le prompt de permission — diff pour Edit, commande pour Bash, JSON générique sinon. */
export async function describeToolCall(tool: ToolDefinition, input: unknown, cwd: string): Promise<string> {
  const record = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;

  switch (tool.name) {
    case "Bash":
      return String(record.command ?? "");
    case "Write": {
      const content = String(record.content ?? "");
      const preview = content.length > 2000 ? `${content.slice(0, 2000)}\n… (tronqué)` : content;
      return `${String(record.file_path ?? "?")}\n\n${preview}`;
    }
    case "Edit":
      return previewEditDiff(String(record.file_path ?? ""), String(record.old_string ?? ""), String(record.new_string ?? ""), cwd);
    default:
      return JSON.stringify(input, null, 2);
  }
}

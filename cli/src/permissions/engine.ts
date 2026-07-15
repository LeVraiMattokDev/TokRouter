import type { ToolDefinition } from "../tools/types.js";

export type PermissionMode = "default" | "acceptEdits" | "plan" | "bypassPermissions";
export type PermissionDecision = "allow" | "deny" | "ask";

const PERMISSION_MODES: readonly PermissionMode[] = ["default", "acceptEdits", "plan", "bypassPermissions"];

export function isValidPermissionMode(value: string): value is PermissionMode {
  return (PERMISSION_MODES as readonly string[]).includes(value);
}

/**
 * Pure : décide si un appel d'outil est autorisé, refusé, ou doit être
 * demandé — sans aucune I/O, sans connaître l'historique de session (voir
 * ToolRunner pour la mémorisation "autorisé pour la session").
 */
export function decide(mode: PermissionMode, tool: Pick<ToolDefinition, "mutatesFilesystem" | "mutatesSystem">): PermissionDecision {
  const mutates = tool.mutatesFilesystem || tool.mutatesSystem;
  if (!mutates) return "allow";

  switch (mode) {
    case "bypassPermissions":
      return "allow";
    case "plan":
      // Un vrai garde-fou, pas une suggestion d'UI : refusé, jamais demandé.
      return "deny";
    case "acceptEdits":
      // Une édition de fichier scopée est un risque strictement plus faible
      // qu'un shell arbitraire (Bash) — seul Bash redemande en acceptEdits.
      return tool.mutatesSystem ? "ask" : "allow";
    case "default":
      return "ask";
    default:
      return "ask";
  }
}

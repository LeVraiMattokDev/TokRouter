import type { ToolCallResult } from "./loop.js";
import type { ToolDefinition } from "../tools/types.js";
import type { ToolRegistry } from "../tools/registry.js";
import { decide, type PermissionMode } from "../permissions/engine.js";
import { runHooks } from "../hooks/engine.js";
import type { HooksConfig } from "../config/schema.js";

export type PermissionChoice = "once" | "session" | "deny";
export type PermissionAsker = (tool: ToolDefinition, input: unknown) => Promise<PermissionChoice>;

export type ToolRunnerOptions = {
  registry: ToolRegistry;
  cwd: string;
  permissionMode: PermissionMode;
  /** Résout un "ask" — en mode interactif, affiche le prompt ; en mode non-interactif, renvoie "deny" (jamais un blocage silencieux en attente d'un tty inexistant). */
  askPermission: PermissionAsker;
  hooks?: HooksConfig | null;
};

/**
 * Construit le handler d'appel d'outil branché sur core/loop.ts : résout le
 * nom + les arguments JSON, exécute les hooks PreToolUse (qui peuvent
 * court-circuiter le moteur de permission — block refuse, approve autorise,
 * quel que soit le mode), applique sinon le moteur de permission normal (avec
 * mémoire "autorisé pour la session"), exécute, puis exécute les hooks
 * PostToolUse (qui peuvent transformer un succès en échec, jamais l'inverse).
 */
export function createToolCallHandler(opts: ToolRunnerOptions): (name: string, argsJson: string) => Promise<ToolCallResult> {
  const sessionAllowed = new Set<string>();

  return async (name, argsJson) => {
    const tool = opts.registry.get(name);
    if (!tool) {
      return { output: `Outil inconnu : "${name}".`, isError: true };
    }

    let input: unknown;
    try {
      input = argsJson ? JSON.parse(argsJson) : {};
    } catch {
      return { output: `Arguments JSON invalides pour l'outil "${name}".`, isError: true };
    }

    const preHookDecision = await runHooks(opts.hooks ?? null, "PreToolUse", name, input, opts.cwd);
    if (preHookDecision?.decision === "block") {
      return { output: preHookDecision.reason ?? `Bloqué par un hook PreToolUse : appel de l'outil "${name}".`, isError: true };
    }

    let decision = preHookDecision?.decision === "approve" ? "allow" : decide(opts.permissionMode, tool);
    if (decision === "ask" && sessionAllowed.has(name)) decision = "allow";

    if (decision === "ask") {
      const choice = await opts.askPermission(tool, input);
      if (choice === "deny") {
        decision = "deny";
      } else {
        decision = "allow";
        if (choice === "session") sessionAllowed.add(name);
      }
    }

    if (decision === "deny") {
      return { output: `Refusé (permission non accordée) : appel de l'outil "${name}".`, isError: true };
    }

    let result: ToolCallResult;
    try {
      result = await tool.execute(input, { cwd: opts.cwd });
    } catch (err) {
      result = { output: `Erreur dans l'outil "${name}" : ${err instanceof Error ? err.message : String(err)}`, isError: true };
    }

    const postHookDecision = await runHooks(opts.hooks ?? null, "PostToolUse", name, input, opts.cwd);
    if (postHookDecision?.decision === "block") {
      return { output: postHookDecision.reason ?? `Bloqué par un hook PostToolUse après l'exécution de "${name}".`, isError: true };
    }

    return result;
  };
}

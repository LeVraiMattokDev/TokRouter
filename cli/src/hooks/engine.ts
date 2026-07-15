import { spawn } from "node:child_process";
import type { HookDefinition, HookEvent, HooksConfig } from "../config/schema.js";

export type HookDecision = { decision: "block" | "approve"; reason?: string };

const DEFAULT_HOOK_TIMEOUT_MS = 10_000;

/** Pure : un matcher absent correspond à tout ; sinon regex sur le nom d'outil. Une regex invalide ne matche jamais rien plutôt que de planter. */
export function hookMatches(hook: HookDefinition, toolName: string | undefined): boolean {
  if (!hook.matcher) return true;
  if (!toolName) return false;
  try {
    return new RegExp(hook.matcher).test(toolName);
  } catch {
    return false;
  }
}

/**
 * Pure : parse la sortie stdout d'un hook en décision, ou null si absente,
 * vide, ou malformée — "pas d'avis", jamais une exception. Un hook cassé ne
 * doit jamais bloquer ni approuver silencieusement tout par accident.
 */
export function parseHookOutput(stdout: string): HookDecision | null {
  const trimmed = stdout.trim();
  if (!trimmed) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null || !("decision" in parsed)) return null;
  const decision = (parsed as { decision: unknown }).decision;
  if (decision !== "block" && decision !== "approve") return null;

  const reasonValue = (parsed as { reason?: unknown }).reason;
  return { decision, reason: typeof reasonValue === "string" ? reasonValue : undefined };
}

export type HookPayload = { event: HookEvent; toolName?: string; input?: unknown; cwd: string };

function runHookCommand(command: string, payload: HookPayload, cwd: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, cwd, timeout: timeoutMs });
    let stdout = "";
    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on("close", (code) => resolve(code === 0 ? stdout : ""));
    child.on("error", () => resolve(""));
    child.stdin?.write(JSON.stringify(payload));
    child.stdin?.end();
  });
}

/**
 * Exécute dans l'ordre les hooks d'un événement qui matchent le nom
 * d'outil, et retourne la première décision non-null rencontrée. Un hook en
 * échec (timeout, sortie non-zéro, JSON malformé) = "pas d'avis" — jamais un
 * bloquage ou une approbation silencieuse de tout à cause d'un script cassé.
 */
export async function runHooks(
  hooksConfig: HooksConfig | null,
  event: HookEvent,
  toolName: string | undefined,
  input: unknown,
  cwd: string,
): Promise<HookDecision | null> {
  const hooks = hooksConfig?.[event];
  if (!hooks || hooks.length === 0) return null;

  for (const hook of hooks) {
    if (!hookMatches(hook, toolName)) continue;
    const stdout = await runHookCommand(hook.command, { event, toolName, input, cwd }, cwd, hook.timeoutMs ?? DEFAULT_HOOK_TIMEOUT_MS);
    const decision = parseHookOutput(stdout);
    if (decision) return decision;
  }
  return null;
}

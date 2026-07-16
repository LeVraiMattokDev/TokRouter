import type { ChatCompletionMessage } from "../api/client.js";
import type { MessageWithParts } from "../session/types.js";

/**
 * Traduit l'historique en *parts* vers le format de messages OpenAI attendu
 * par l'API TokRouter. Le modèle interne (parts typées) est plus riche que le
 * fil OpenAI : cette fonction est la frontière où on aplati proprement.
 *
 * - Un message assistant devient un message `assistant` (texte concaténé) plus
 *   d'éventuels `tool_calls` (issus des parts `tool`), suivi d'un message
 *   `tool` par appel terminé (résultat). L'ordre outil→résultat est requis par
 *   l'API : un `tool_calls` sans le `tool` correspondant juste après est rejeté.
 * - Les parts `reasoning` ne sont pas renvoyées à l'API (l'API n'accepte pas le
 *   reasoning en entrée) — elles ne servent qu'à l'affichage.
 */
export function partsToApiMessages(messages: MessageWithParts[], systemPrompt?: string): ChatCompletionMessage[] {
  const out: ChatCompletionMessage[] = [];
  if (systemPrompt) out.push({ role: "system", content: systemPrompt });

  for (const { info, parts } of messages) {
    if (info.role === "user") {
      const text = parts
        .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
        .map((p) => p.text)
        .join("");
      out.push({ role: "user", content: text });
      continue;
    }

    // Assistant
    const text = parts
      .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
      .map((p) => p.text)
      .join("");
    const toolParts = parts.filter((p): p is Extract<typeof p, { type: "tool" }> => p.type === "tool");
    const toolCalls = toolParts.map((p) => ({
      id: p.callID,
      type: "function" as const,
      function: {
        name: p.tool,
        arguments:
          p.state.status === "pending" ? "{}" : JSON.stringify(p.state.input ?? {}),
      },
    }));

    // Un message assistant sans texte NI appel d'outil (ex: étape en cours,
    // encore vide) ne doit pas être envoyé à l'API — un message assistant vide
    // en fin de fil est au mieux inutile, au pire rejeté.
    if (text || toolCalls.length > 0) {
      out.push({
        role: "assistant",
        content: text || null,
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      });
    }

    for (const p of toolParts) {
      const content =
        p.state.status === "completed"
          ? p.state.output
          : p.state.status === "error"
            ? `Erreur : ${p.state.error}`
            : "(appel d'outil non terminé)";
      out.push({ role: "tool", content, tool_call_id: p.callID });
    }
  }

  return out;
}

// --- Parsing des deltas de streaming (SSE OpenAI) -------------------------

export function extractTextDelta(event: unknown): string | null {
  const content = getChoiceDelta(event)?.content;
  return typeof content === "string" ? content : null;
}

/** Certains modèles (via OpenRouter) streament la chaîne de raisonnement dans `delta.reasoning`. */
export function extractReasoningDelta(event: unknown): string | null {
  const delta = getChoiceDelta(event);
  const reasoning = (delta as { reasoning?: unknown } | undefined)?.reasoning;
  return typeof reasoning === "string" ? reasoning : null;
}

export type StreamingToolCall = { id: string; name: string; arguments: string };

/** Accumule les fragments de tool_calls (id/name arrivent tôt, arguments par morceaux) dans une map indexée par position. */
export function accumulateToolCallDeltas(acc: Map<number, StreamingToolCall>, event: unknown): void {
  const delta = getChoiceDelta(event);
  const calls = (delta as { tool_calls?: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }> } | undefined)?.tool_calls;
  for (const tc of calls ?? []) {
    const existing = acc.get(tc.index) ?? { id: "", name: "", arguments: "" };
    if (tc.id) existing.id = tc.id;
    if (tc.function?.name) existing.name += tc.function.name;
    if (tc.function?.arguments) existing.arguments += tc.function.arguments;
    acc.set(tc.index, existing);
  }
}

export function collectToolCalls(acc: Map<number, StreamingToolCall>): StreamingToolCall[] {
  return [...acc.entries()].sort(([a], [b]) => a - b).map(([, tc]) => tc);
}

export type ParsedUsage = { input: number; output: number; cost: number };

/** Extrait l'usage du chunk final (`stream_options.include_usage`) — tokens + coût USD amont. */
export function extractUsage(event: unknown): ParsedUsage | null {
  if (typeof event !== "object" || event === null) return null;
  const usage = (event as { usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } }).usage;
  if (!usage) return null;
  return {
    input: usage.prompt_tokens ?? 0,
    output: usage.completion_tokens ?? 0,
    cost: typeof usage.cost === "number" ? usage.cost : 0,
  };
}

function getChoiceDelta(event: unknown): { content?: unknown } | undefined {
  if (typeof event !== "object" || event === null) return undefined;
  const choices = (event as { choices?: Array<{ delta?: { content?: unknown } }> }).choices;
  return choices?.[0]?.delta;
}

export const SSE_DONE = Symbol("sse-done");

/**
 * Pure : parse un seul bloc d'événement SSE déjà délimité (texte entre deux
 * `\n\n`). Gère les champs `data:` multi-lignes selon la spec SSE (joints
 * par `\n`). Retourne `SSE_DONE` sur `data: [DONE]` (marqueur de fin du
 * protocole OpenAI), `null` sur un événement sans `data:` ou dont le JSON
 * est malformé (jamais un throw — un fragment illisible est ignoré, pas
 * fatal).
 */
export function parseSSEEvent(rawEvent: string): unknown {
  const dataLines = rawEvent
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, ""));
  if (dataLines.length === 0) return null;

  const data = dataLines.join("\n");
  if (data === "[DONE]") return SSE_DONE;

  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

/**
 * Générateur async sur un ReadableStream d'octets, bufferisé sur les
 * frontières `\n\n` — gère un `data:` coupé entre deux chunks réseau, ce qui
 * arrive régulièrement en pratique sur un flux SSE.
 */
export async function* parseSSEStream(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });

      let boundary: number;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const rawEvent = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const parsed = parseSSEEvent(rawEvent);
        if (parsed === SSE_DONE) return;
        if (parsed !== null) yield parsed;
      }

      if (done) {
        if (buffer.trim()) {
          const parsed = parseSSEEvent(buffer);
          if (parsed !== null && parsed !== SSE_DONE) yield parsed;
        }
        return;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

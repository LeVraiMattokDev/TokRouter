import { ApiClient } from "../api/client.js";

/** Encode un objet en un événement SSE `data: …\n\n` (format OpenAI streaming). */
export function sseData(obj: unknown): string {
  return `data: ${JSON.stringify(obj)}\n\n`;
}

/** Chunk de delta de texte. */
export function textChunk(text: string): string {
  return sseData({ choices: [{ delta: { content: text } }] });
}

/** Chunk d'appel d'outil (un seul, index 0). */
export function toolChunk(id: string, name: string, args: string): string {
  return sseData({ choices: [{ delta: { tool_calls: [{ index: 0, id, function: { name, arguments: args } }] } }] });
}

/** Chunk d'usage final (`stream_options.include_usage`). */
export function usageChunk(input: number, output: number, cost: number): string {
  return sseData({ choices: [{ delta: {} }], usage: { prompt_tokens: input, completion_tokens: output, cost } });
}

export const DONE = "data: [DONE]\n\n";

/** Construit une Response SSE streamée à partir de morceaux de texte pré-formatés. */
export function sseResponse(chunks: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

/**
 * Vrai ApiClient branché sur un fetch factice : chaque appel à
 * postChatCompletion renvoie la Response suivante de la file. Aucun réseau —
 * c'est ainsi qu'on teste toute la boucle d'agent de façon déterministe.
 */
export function fakeClient(responses: Response[]): ApiClient {
  let index = 0;
  const fetchImpl = (async () => {
    const res = responses[index] ?? responses[responses.length - 1];
    index += 1;
    return res;
  }) as unknown as typeof fetch;
  return new ApiClient({ apiKey: "test-key", baseUrl: "http://test.local", fetchImpl });
}

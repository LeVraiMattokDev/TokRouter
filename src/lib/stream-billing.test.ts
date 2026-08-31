import { describe, expect, it } from "vitest";
import { settleStreamOnDisconnect } from "./stream-billing";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Reproduit la forme réelle d'un flux de complétion : le contenu d'abord, et
 * le bloc `usage` — le seul qui permette de facturer — uniquement dans le
 * dernier événement, comme le font OpenRouter et les fournisseurs compatibles
 * OpenAI avec `stream_options.include_usage`.
 */
function completionStream(chunks: string[], delayMs = 5) {
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const chunk of chunks) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

/** Le transformateur de production : l'usage n'est lu qu'au fil du flux, et la facturation a lieu dans `flush()`. */
function billingTransform(billed: { usage: unknown }) {
  let seen: unknown = null;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      const text = decoder.decode(chunk);
      const match = text.match(/"usage":(\{[^}]*\})/);
      if (match) seen = JSON.parse(match[1]);
      controller.enqueue(chunk);
    },
    flush() {
      billed.usage = seen;
    },
  });
}

const CONTENT = 'data: {"choices":[{"delta":{"content":"bonjour"}}]}\n';
const USAGE = 'data: {"usage":{"total_tokens":4242}}\n';

describe("settleStreamOnDisconnect", () => {
  it("bills a stream the client reads to completion", async () => {
    const billed = { usage: null as unknown };
    const stream = settleStreamOnDisconnect(
      completionStream([CONTENT, USAGE]),
      billingTransform(billed),
    );

    const reader = stream.getReader();
    while (!(await reader.read()).done) {
      /* le client lit tout */
    }

    expect(billed.usage).toEqual({ total_tokens: 4242 });
  });

  it("still bills when the client hangs up before the final usage event", async () => {
    const billed = { usage: null as unknown };
    const disconnects: number[] = [];
    const stream = settleStreamOnDisconnect(
      completionStream([CONTENT, USAGE]),
      billingTransform(billed),
      () => disconnects.push(1),
    );

    const reader = stream.getReader();
    await reader.read(); // le client encaisse le contenu…
    await reader.cancel("client parti"); // …puis raccroche avant l'usage

    // Le drain continue en tâche de fond : on lui laisse le temps de finir.
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(disconnects).toHaveLength(1);
    // C'est toute la garantie : la génération a été produite, donc elle est facturée.
    expect(billed.usage).toEqual({ total_tokens: 4242 });
  });

  it("returns from cancel() without waiting for the rest of the generation", async () => {
    const billed = { usage: null as unknown };
    const stream = settleStreamOnDisconnect(
      // 400 ms de génération restante après le premier événement
      completionStream([CONTENT, USAGE], 200),
      billingTransform(billed),
    );

    const reader = stream.getReader();
    await reader.read();
    const startedAt = Date.now();
    await reader.cancel("client parti");
    // Raccrocher doit rendre la main tout de suite, pas au bout de la génération.
    expect(Date.now() - startedAt).toBeLessThan(150);

    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(billed.usage).toEqual({ total_tokens: 4242 });
  });

  it("surfaces an upstream failure to the client instead of hanging", async () => {
    // L'erreur arrive APRÈS le premier événement, comme une vraie coupure en
    // cours de génération — pas au montage du flux.
    const failing = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode(CONTENT));
        await new Promise((resolve) => setTimeout(resolve, 5));
        controller.error(new Error("upstream coupé"));
      },
    });
    const stream = settleStreamOnDisconnect(failing, billingTransform({ usage: null }));

    const reader = stream.getReader();
    await reader.read();
    await expect(reader.read()).rejects.toThrow("upstream coupé");
  });
});

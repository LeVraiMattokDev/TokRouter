import { describe, expect, it } from "vitest";
import { parseSSEEvent, parseSSEStream, SSE_DONE } from "./sse.js";

describe("parseSSEEvent", () => {
  it("parses a single-line data field as JSON", () => {
    expect(parseSSEEvent('data: {"foo":"bar"}')).toEqual({ foo: "bar" });
  });

  it("joins multi-line data fields with \\n per the SSE spec", () => {
    const event = 'data: {"foo":\ndata: "bar"}';
    expect(parseSSEEvent(event)).toEqual({ foo: "bar" });
  });

  it("returns SSE_DONE on the OpenAI [DONE] terminator", () => {
    expect(parseSSEEvent("data: [DONE]")).toBe(SSE_DONE);
  });

  it("returns null for an event with no data: line", () => {
    expect(parseSSEEvent("event: ping")).toBeNull();
  });

  it("returns null (never throws) on malformed JSON — an unreadable fragment is ignored, not fatal", () => {
    expect(parseSSEEvent("data: {not json")).toBeNull();
  });

  it("strips a leading space after the colon, per the SSE spec", () => {
    expect(parseSSEEvent('data:{"a":1}')).toEqual({ a: 1 });
    expect(parseSSEEvent('data: {"a":1}')).toEqual({ a: 1 });
  });
});

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i < chunks.length) {
        controller.enqueue(encoder.encode(chunks[i]));
        i += 1;
      } else {
        controller.close();
      }
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<unknown[]> {
  const out: unknown[] = [];
  for await (const event of parseSSEStream(stream)) out.push(event);
  return out;
}

describe("parseSSEStream", () => {
  it("yields each event from a normally-chunked stream", async () => {
    const stream = streamFromChunks(['data: {"n":1}\n\n', 'data: {"n":2}\n\n', "data: [DONE]\n\n"]);
    expect(await collect(stream)).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it("reassembles a data: line split across two network chunks", async () => {
    // The boundary lands mid-JSON, mid-word — the realistic adversarial case.
    const stream = streamFromChunks(['data: {"n":1', '23}\n\n', "data: [DONE]\n\n"]);
    expect(await collect(stream)).toEqual([{ n: 123 }]);
  });

  it("reassembles a data: line split exactly at the \\n\\n boundary itself", async () => {
    const stream = streamFromChunks(['data: {"n":1}\n', "\n", "data: [DONE]\n\n"]);
    expect(await collect(stream)).toEqual([{ n: 1 }]);
  });

  it("stops at [DONE] even if more chunks would follow", async () => {
    const stream = streamFromChunks(['data: {"n":1}\n\n', "data: [DONE]\n\n", 'data: {"n":999}\n\n']);
    expect(await collect(stream)).toEqual([{ n: 1 }]);
  });

  it("ignores malformed fragments instead of crashing the whole stream", async () => {
    const stream = streamFromChunks(["data: {not json}\n\n", 'data: {"n":1}\n\n', "data: [DONE]\n\n"]);
    expect(await collect(stream)).toEqual([{ n: 1 }]);
  });

  it("handles a stream that ends without a trailing [DONE] by flushing a final buffered event", async () => {
    const stream = streamFromChunks(['data: {"n":1}\n\n', 'data: {"n":2}']);
    expect(await collect(stream)).toEqual([{ n: 1 }, { n: 2 }]);
  });
});

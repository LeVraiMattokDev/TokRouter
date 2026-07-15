import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApiClient } from "../api/client.js";
import { createConversation } from "./conversation.js";
import { runTurn } from "./loop.js";

function fakeSSEResponse(chunks: string[], init?: { status?: number }): Response {
  const encoder = new TextEncoder();
  let i = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < chunks.length) {
        controller.enqueue(encoder.encode(chunks[i]));
        i += 1;
      } else {
        controller.close();
      }
    },
  });
  return new Response(body, { status: init?.status ?? 200 });
}

describe("runTurn", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "tokcode-loop-test-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("streams text deltas and appends the user + assistant turns to conversation state", async () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"Bon"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"jour"}}]}\n\n',
      "data: [DONE]\n\n",
    ];
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => fakeSSEResponse(chunks),
    });

    const deltas: string[] = [];
    const conv = createConversation("test-model");
    const next = await runTurn(conv, "salut", { client, onDelta: (d) => deltas.push(d), cwd: dir });

    expect(deltas).toEqual(["Bon", "jour"]);
    expect(next.messages).toEqual([
      { role: "user", content: "salut" },
      { role: "assistant", content: "Bonjour" },
    ]);
  });

  it("persists the session under the injected cwd, not the real process cwd", async () => {
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => fakeSSEResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', "data: [DONE]\n\n"]),
    });
    const conv = createConversation("test-model");
    const next = await runTurn(conv, "hi", { client, cwd: dir });

    const raw = await readFile(join(dir, ".tokcode", "sessions", `${next.id}.json`), "utf8");
    expect(JSON.parse(raw).id).toBe(next.id);
  });

  it("ignores non-text SSE events (e.g. a final usage-only chunk) without crashing", async () => {
    const chunks = [
      'data: {"choices":[{"delta":{"content":"ok"}}]}\n\n',
      'data: {"choices":[{"delta":{}}],"usage":{"total_tokens":42}}\n\n',
      "data: [DONE]\n\n",
    ];
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => fakeSSEResponse(chunks),
    });
    const next = await runTurn(createConversation("test-model"), "hi", { client, cwd: dir });
    expect(next.messages.at(-1)).toEqual({ role: "assistant", content: "ok" });
  });

  it("throws a TokRouterApiError with the server's message on a non-2xx response, never a raw fetch/JSON crash", async () => {
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: { message: "clé invalide", type: "invalid_request_error", code: "invalid_api_key" } }), {
          status: 401,
        }),
    });
    await expect(runTurn(createConversation("test-model"), "hi", { client, cwd: dir })).rejects.toThrow("clé invalide");
  });

  it("executes a tool call requested by the model, feeds the result back, and returns the model's follow-up text", async () => {
    let call = 0;
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => {
        call += 1;
        if (call === 1) {
          // Premier tour : le modèle demande un appel d'outil (streamé en deux fragments d'arguments).
          return fakeSSEResponse([
            'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"Bash","arguments":"{\\"comm"}}]}}]}\n\n',
            'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"and\\":\\"ls\\"}"}}]}}]}\n\n',
            "data: [DONE]\n\n",
          ]);
        }
        // Deuxième tour : le modèle répond avec le résultat de l'outil en contexte.
        return fakeSSEResponse(['data: {"choices":[{"delta":{"content":"Voilà."}}]}\n\n', "data: [DONE]\n\n"]);
      },
    });

    const toolCalls: Array<{ name: string; args: string }> = [];
    const next = await runTurn(createConversation("test-model"), "liste les fichiers", {
      client,
      cwd: dir,
      tools: [{ type: "function", function: { name: "Bash", description: "run a command", parameters: {} } }],
      onToolCall: (name, args) => toolCalls.push({ name, args }),
      handleToolCall: async (name, argsJson) => {
        expect(name).toBe("Bash");
        expect(JSON.parse(argsJson)).toEqual({ command: "ls" });
        return { output: "file1.txt\nfile2.txt" };
      },
    });

    expect(call).toBe(2);
    expect(toolCalls).toEqual([{ name: "Bash", args: '{"command":"ls"}' }]);
    expect(next.messages).toEqual([
      { role: "user", content: "liste les fichiers" },
      { role: "assistant", content: null, toolCalls: [{ id: "call_1", type: "function", function: { name: "Bash", arguments: '{"command":"ls"}' } }] },
      { role: "tool", content: "file1.txt\nfile2.txt", toolCallId: "call_1" },
      { role: "assistant", content: "Voilà." },
    ]);
  });

  it("stops after maxIterations with a clear safety message instead of looping forever", async () => {
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () =>
        fakeSSEResponse([
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_x","function":{"name":"Bash","arguments":"{}"}}]}}]}\n\n',
          "data: [DONE]\n\n",
        ]),
    });

    const next = await runTurn(createConversation("test-model"), "boucle", {
      client,
      cwd: dir,
      maxIterations: 2,
      handleToolCall: async () => ({ output: "ok" }),
    });

    expect(next.messages.at(-1)).toEqual({
      role: "assistant",
      content: expect.stringContaining("Nombre maximal d'itérations"),
    });
  });

  it("stops after one tool-call round when no handleToolCall is provided (v0 behaviour preserved)", async () => {
    let call = 0;
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => {
        call += 1;
        return fakeSSEResponse([
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"Bash","arguments":"{}"}}]}}]}\n\n',
          "data: [DONE]\n\n",
        ]);
      },
    });

    const next = await runTurn(createConversation("test-model"), "hi", { client, cwd: dir });
    expect(call).toBe(1);
    expect(next.messages.at(-1)).toEqual({
      role: "assistant",
      content: null,
      toolCalls: [{ id: "call_1", type: "function", function: { name: "Bash", arguments: "{}" } }],
    });
  });

  it("retries exactly once on a 429 (with the injected sleep) and then succeeds", async () => {
    let call = 0;
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => {
        call += 1;
        if (call === 1) {
          return new Response(JSON.stringify({ error: { message: "trop de requêtes", type: "rate_limit_error", code: "rate_limit_exceeded" } }), {
            status: 429,
            headers: { "retry-after": "2" },
          });
        }
        return fakeSSEResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', "data: [DONE]\n\n"]);
      },
    });

    const sleeps: number[] = [];
    const notices: number[] = [];
    const next = await runTurn(createConversation("test-model"), "hi", {
      client,
      cwd: dir,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
      onRateLimited: (ms) => notices.push(ms),
    });

    expect(call).toBe(2);
    expect(sleeps).toEqual([2000]);
    expect(notices).toEqual([2000]);
    expect(next.messages.at(-1)).toEqual({ role: "assistant", content: "ok" });
  });

  it("gives up with a clear error after a second consecutive 429, never retrying more than once", async () => {
    let call = 0;
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => {
        call += 1;
        return new Response(JSON.stringify({ error: { message: "trop de requêtes", type: "rate_limit_error", code: "rate_limit_exceeded" } }), {
          status: 429,
          headers: { "retry-after": "1" },
        });
      },
    });

    await expect(
      runTurn(createConversation("test-model"), "hi", { client, cwd: dir, sleep: async () => {} }),
    ).rejects.toThrow("trop de requêtes");
    expect(call).toBe(2);
  });
});

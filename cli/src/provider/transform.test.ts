import { describe, expect, it } from "vitest";
import {
  accumulateToolCallDeltas,
  collectToolCalls,
  extractReasoningDelta,
  extractTextDelta,
  extractUsage,
  partsToApiMessages,
  type StreamingToolCall,
} from "./transform.js";
import type { MessageWithParts } from "../session/types.js";

function msg(over: Partial<MessageWithParts>): MessageWithParts {
  return { info: { id: "m", sessionID: "s", role: "user", time: { created: 0 } }, parts: [], ...over } as MessageWithParts;
}

describe("partsToApiMessages", () => {
  it("préfixe le prompt système et aplatit les parts texte utilisateur", () => {
    const out = partsToApiMessages(
      [msg({ parts: [{ id: "p", sessionID: "s", messageID: "m", type: "text", text: "salut" }] })],
      "SYS",
    );
    expect(out[0]).toEqual({ role: "system", content: "SYS" });
    expect(out[1]).toEqual({ role: "user", content: "salut" });
  });

  it("émet assistant + tool_calls suivis du message tool (ordre requis par l'API)", () => {
    const assistant = msg({
      info: { id: "a", sessionID: "s", role: "assistant", modelID: "x", agent: "build", time: { created: 0 }, cost: 0, tokens: { input: 0, output: 0 } },
      parts: [
        { id: "t1", sessionID: "s", messageID: "a", type: "text", text: "je fais" },
        {
          id: "tc", sessionID: "s", messageID: "a", type: "tool", callID: "call_1", tool: "Read",
          state: { status: "completed", input: { file_path: "a.ts" }, output: "contenu", time: { start: 0, end: 1 } },
        },
      ],
    });
    const out = partsToApiMessages([assistant]);
    expect(out[0].role).toBe("assistant");
    expect(out[0].tool_calls?.[0]).toMatchObject({ id: "call_1", function: { name: "Read" } });
    expect(out[1]).toEqual({ role: "tool", content: "contenu", tool_call_id: "call_1" });
  });

  it("n'émet pas de message assistant vide (étape en cours)", () => {
    const empty = msg({
      info: { id: "a", sessionID: "s", role: "assistant", modelID: "x", agent: "build", time: { created: 0 }, cost: 0, tokens: { input: 0, output: 0 } },
      parts: [{ id: "ss", sessionID: "s", messageID: "a", type: "step-start" }],
    });
    expect(partsToApiMessages([empty])).toEqual([]);
  });
});

describe("parsing des deltas", () => {
  it("extrait le texte, le reasoning et l'usage", () => {
    expect(extractTextDelta({ choices: [{ delta: { content: "hi" } }] })).toBe("hi");
    expect(extractReasoningDelta({ choices: [{ delta: { reasoning: "hmm" } }] })).toBe("hmm");
    expect(extractUsage({ usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.002 } })).toEqual({ input: 10, output: 5, cost: 0.002 });
    expect(extractTextDelta({ choices: [{ delta: {} }] })).toBeNull();
  });

  it("accumule les fragments de tool_calls", () => {
    const acc = new Map<number, StreamingToolCall>();
    accumulateToolCallDeltas(acc, { choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "Ba" } }] } }] });
    accumulateToolCallDeltas(acc, { choices: [{ delta: { tool_calls: [{ index: 0, function: { name: "sh", arguments: '{"a":' } }] } }] });
    accumulateToolCallDeltas(acc, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "1}" } }] } }] });
    expect(collectToolCalls(acc)).toEqual([{ id: "c1", name: "Bash", arguments: '{"a":1}' }]);
  });
});

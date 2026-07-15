import { describe, expect, it } from "vitest";
import { processChunk } from "./prompt.js";

describe("processChunk (pure)", () => {
  it("appends a single typed character", () => {
    const result = processChunk("sk-", "t");
    expect(result).toMatchObject({ input: "sk-t", appended: 1, deleted: 0, submitted: false, cancelled: false });
  });

  it("appends an entire multi-character paste in one chunk — the actual reported bug: a paste arrives as one data event, not one event per character", () => {
    const result = processChunk("", "sk-tok-abcdef1234567890");
    expect(result.input).toBe("sk-tok-abcdef1234567890");
    expect(result.appended).toBe("sk-tok-abcdef1234567890".length);
    expect(result.submitted).toBe(false);
  });

  it("submits on Enter (\\n) even when it's the last character of a larger pasted chunk", () => {
    // A clipboard value copied with a trailing newline — common when copying from a file or terminal.
    const result = processChunk("", "sk-tok-abc123\n");
    expect(result.input).toBe("sk-tok-abc123");
    expect(result.submitted).toBe(true);
  });

  it("submits on \\r as well", () => {
    const result = processChunk("abc", "\r");
    expect(result.submitted).toBe(true);
    expect(result.input).toBe("abc");
  });

  it("handles backspace removing exactly one character", () => {
    const result = processChunk("abc", String.fromCharCode(127));
    expect(result.input).toBe("ab");
    expect(result.deleted).toBe(1);
    expect(result.appended).toBe(0);
  });

  it("handles multiple backspaces arriving in a single chunk", () => {
    const result = processChunk("abcdef", String.fromCharCode(127).repeat(3));
    expect(result.input).toBe("abc");
    expect(result.deleted).toBe(3);
  });

  it("ignores backspace on empty input instead of underflowing", () => {
    const result = processChunk("", String.fromCharCode(127));
    expect(result.input).toBe("");
    expect(result.deleted).toBe(0);
  });

  it("processes a mixed chunk of typed chars, a backspace, and more chars as if each arrived separately", () => {
    // e.g. autocomplete/IME chunking can combine several logical keystrokes into one data event.
    const result = processChunk("ab", `c${String.fromCharCode(127)}d`);
    // "ab" + "c" -> "abc", backspace -> "ab", + "d" -> "abd"
    expect(result.input).toBe("abd");
  });

  it("cancels on Ctrl+C without submitting", () => {
    const result = processChunk("abc", String.fromCharCode(3));
    expect(result.cancelled).toBe(true);
    expect(result.submitted).toBe(false);
    expect(result.input).toBe("abc");
  });

  it("submits on Ctrl+D (EOF)", () => {
    const result = processChunk("abc", String.fromCharCode(4));
    expect(result.submitted).toBe(true);
    expect(result.input).toBe("abc");
  });
});

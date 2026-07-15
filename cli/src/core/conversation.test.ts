import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendMessage, createConversation, saveSession, sessionFilePath, toApiMessages } from "./conversation.js";

describe("createConversation", () => {
  it("starts with no messages when no system prompt is given", () => {
    const conv = createConversation("gpt-4o");
    expect(conv.messages).toEqual([]);
    expect(conv.model).toBe("gpt-4o");
    expect(conv.id).toBeTruthy();
  });

  it("seeds a system message when a system prompt is given", () => {
    const conv = createConversation("gpt-4o", "Tu es utile.");
    expect(conv.messages).toEqual([{ role: "system", content: "Tu es utile." }]);
  });
});

describe("appendMessage", () => {
  it("returns a new state without mutating the original", () => {
    const conv = createConversation("gpt-4o");
    const next = appendMessage(conv, { role: "user", content: "salut" });
    expect(conv.messages).toEqual([]);
    expect(next.messages).toEqual([{ role: "user", content: "salut" }]);
    expect(next).not.toBe(conv);
  });

  it("bumps updatedAt", async () => {
    const conv = createConversation("gpt-4o");
    await new Promise((r) => setTimeout(r, 2));
    const next = appendMessage(conv, { role: "user", content: "salut" });
    expect(new Date(next.updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(conv.createdAt).getTime());
  });
});

describe("toApiMessages", () => {
  it("maps conversation messages to the API's {role, content} shape", () => {
    const conv = appendMessage(createConversation("gpt-4o", "sys"), { role: "user", content: "hello" });
    expect(toApiMessages(conv)).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "hello" },
    ]);
  });
});

describe("saveSession", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "tokcode-session-test-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes the conversation state to .tokcode/sessions/<id>.json under cwd", async () => {
    const conv = appendMessage(createConversation("gpt-4o"), { role: "user", content: "hi" });
    await saveSession(conv, dir);

    const raw = await readFile(sessionFilePath(conv, dir), "utf8");
    expect(JSON.parse(raw)).toMatchObject({ id: conv.id, model: "gpt-4o" });
  });
});

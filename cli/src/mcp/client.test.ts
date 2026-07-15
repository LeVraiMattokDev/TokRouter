import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMcpTools, type McpSession } from "./client.js";

const FIXTURE_SERVER = join(dirname(fileURLToPath(import.meta.url)), "__fixtures__", "test-server.mjs");

describe("loadMcpTools (real stdio subprocess — local, free, no external network)", () => {
  // Chaque test doit fermer sa session : sinon le process enfant du fixture reste orphelin après la suite.
  const sessions: McpSession[] = [];
  afterEach(async () => {
    await Promise.all(sessions.splice(0).map((s) => s.close()));
  });

  it("connects, lists tools, and registers them namespaced as mcp__<server>__<tool>", async () => {
    const session = await loadMcpTools({ fixture: { command: process.execPath, args: [FIXTURE_SERVER] } });
    sessions.push(session);

    const names = session.tools.map((t) => t.name).sort();
    expect(names).toEqual(["mcp__fixture__danger", "mcp__fixture__echo"]);
  });

  it("marks a tool with readOnlyHint:true as non-mutating, and a tool without it as mutating by default", async () => {
    const session = await loadMcpTools({ fixture: { command: process.execPath, args: [FIXTURE_SERVER] } });
    sessions.push(session);

    const echo = session.tools.find((t) => t.name === "mcp__fixture__echo");
    const danger = session.tools.find((t) => t.name === "mcp__fixture__danger");
    expect(echo?.mutatesFilesystem).toBe(false);
    expect(echo?.mutatesSystem).toBe(false);
    expect(danger?.mutatesFilesystem).toBe(true);
    expect(danger?.mutatesSystem).toBe(true);
  });

  it("actually calls the tool through the MCP protocol and returns its text content", async () => {
    const session = await loadMcpTools({ fixture: { command: process.execPath, args: [FIXTURE_SERVER] } });
    sessions.push(session);
    const echo = session.tools.find((t) => t.name === "mcp__fixture__echo");
    expect(echo).toBeDefined();

    const result = await echo!.execute({ message: "hello" }, { cwd: process.cwd() });
    expect(result.output).toBe("echo: hello");
    expect(result.isError).toBe(false);
  });

  it("degrades gracefully (empty tool list, warning) when a server command doesn't exist, instead of crashing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const session = await loadMcpTools({ broken: { command: "this-command-does-not-exist-anywhere" } });
    sessions.push(session);
    expect(session.tools).toEqual([]);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("loads tools from the servers that do connect even when another server in the same config is broken", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const session = await loadMcpTools({
      broken: { command: "this-command-does-not-exist-anywhere" },
      fixture: { command: process.execPath, args: [FIXTURE_SERVER] },
    });
    sessions.push(session);
    expect(session.tools.map((t) => t.name).sort()).toEqual(["mcp__fixture__danger", "mcp__fixture__echo"]);
    errorSpy.mockRestore();
  });

  it("close() resolves cleanly even when called twice, and never throws", async () => {
    const session = await loadMcpTools({ fixture: { command: process.execPath, args: [FIXTURE_SERVER] } });
    await expect(session.close()).resolves.toBeUndefined();
    await expect(session.close()).resolves.toBeUndefined();
  });
});

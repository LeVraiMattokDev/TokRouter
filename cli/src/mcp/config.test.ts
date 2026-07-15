import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isSseServerConfig, loadMcpConfig } from "./config.js";

describe("loadMcpConfig", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "tokcode-mcp-config-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("returns an empty object when .mcp.json doesn't exist", async () => {
    expect(await loadMcpConfig(dir)).toEqual({});
  });

  it("parses a stdio server declaration", async () => {
    await writeFile(join(dir, ".mcp.json"), JSON.stringify({ mcpServers: { fs: { command: "npx", args: ["-y", "some-server"] } } }));
    const servers = await loadMcpConfig(dir);
    expect(servers.fs).toEqual({ command: "npx", args: ["-y", "some-server"] });
  });

  it("parses an SSE server declaration", async () => {
    await writeFile(join(dir, ".mcp.json"), JSON.stringify({ mcpServers: { remote: { url: "https://example.com/mcp", transport: "sse" } } }));
    const servers = await loadMcpConfig(dir);
    expect(servers.remote).toEqual({ url: "https://example.com/mcp", transport: "sse" });
  });

  it("degrades to an empty object with a warning on malformed JSON, instead of crashing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await writeFile(join(dir, ".mcp.json"), "{not json");
    expect(await loadMcpConfig(dir)).toEqual({});
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("degrades to an empty object with a warning when the shape doesn't match, instead of crashing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await writeFile(join(dir, ".mcp.json"), JSON.stringify({ mcpServers: { broken: { nope: true } } }));
    expect(await loadMcpConfig(dir)).toEqual({});
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});

describe("isSseServerConfig", () => {
  it("distinguishes an SSE config from a stdio config", () => {
    expect(isSseServerConfig({ url: "https://x", transport: "sse" })).toBe(true);
    expect(isSseServerConfig({ command: "npx" })).toBe(false);
  });
});

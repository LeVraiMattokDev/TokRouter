import { describe, expect, it, vi } from "vitest";
import { createToolCallHandler } from "./tool-runner.js";
import type { ToolDefinition } from "../tools/types.js";
import type { ToolRegistry } from "../tools/registry.js";

function makeRegistry(overrides: Partial<ToolDefinition> = {}): ToolRegistry {
  const tool: ToolDefinition = {
    name: "TestTool",
    description: "test",
    inputSchema: { type: "object", properties: {} },
    mutatesFilesystem: true,
    mutatesSystem: false,
    execute: vi.fn(async (input) => ({ output: `executed with ${JSON.stringify(input)}` })),
    ...overrides,
  };
  return new Map([[tool.name, tool]]);
}

describe("createToolCallHandler", () => {
  it("returns a clear error for an unknown tool name, without touching the registry's execute", async () => {
    const handler = createToolCallHandler({
      registry: makeRegistry(),
      cwd: "/tmp",
      permissionMode: "bypassPermissions",
      askPermission: vi.fn(),
    });
    const result = await handler("DoesNotExist", "{}");
    expect(result.isError).toBe(true);
    expect(result.output).toContain("Outil inconnu");
  });

  it("returns a clear error on malformed JSON arguments instead of throwing", async () => {
    const handler = createToolCallHandler({
      registry: makeRegistry(),
      cwd: "/tmp",
      permissionMode: "bypassPermissions",
      askPermission: vi.fn(),
    });
    const result = await handler("TestTool", "{not json");
    expect(result.isError).toBe(true);
    expect(result.output).toContain("invalides");
  });

  it("executes directly without asking when the mode allows it outright", async () => {
    const askPermission = vi.fn();
    const handler = createToolCallHandler({
      registry: makeRegistry(),
      cwd: "/tmp",
      permissionMode: "bypassPermissions",
      askPermission,
    });
    const result = await handler("TestTool", "{}");
    expect(askPermission).not.toHaveBeenCalled();
    expect(result.output).toContain("executed");
  });

  it("asks for permission when the mode requires it, and denies execution on 'deny'", async () => {
    const askPermission = vi.fn().mockResolvedValue("deny");
    const execute = vi.fn(async () => ({ output: "should not run" }));
    const handler = createToolCallHandler({
      registry: makeRegistry({ execute }),
      cwd: "/tmp",
      permissionMode: "default",
      askPermission,
    });
    const result = await handler("TestTool", "{}");
    expect(askPermission).toHaveBeenCalledOnce();
    expect(execute).not.toHaveBeenCalled();
    expect(result.isError).toBe(true);
    expect(result.output).toContain("Refusé");
  });

  it("executes after an 'once' approval, but asks again on the next call", async () => {
    const askPermission = vi.fn().mockResolvedValue("once");
    const handler = createToolCallHandler({
      registry: makeRegistry(),
      cwd: "/tmp",
      permissionMode: "default",
      askPermission,
    });
    await handler("TestTool", "{}");
    await handler("TestTool", "{}");
    expect(askPermission).toHaveBeenCalledTimes(2);
  });

  it("remembers a 'session' approval and never asks again for that tool", async () => {
    const askPermission = vi.fn().mockResolvedValue("session");
    const handler = createToolCallHandler({
      registry: makeRegistry(),
      cwd: "/tmp",
      permissionMode: "default",
      askPermission,
    });
    await handler("TestTool", "{}");
    await handler("TestTool", "{}");
    await handler("TestTool", "{}");
    expect(askPermission).toHaveBeenCalledTimes(1);
  });

  it("catches a thrown error from a tool's execute and reports it, rather than crashing the handler", async () => {
    const handler = createToolCallHandler({
      registry: makeRegistry({
        execute: async () => {
          throw new Error("boom");
        },
      }),
      cwd: "/tmp",
      permissionMode: "bypassPermissions",
      askPermission: vi.fn(),
    });
    const result = await handler("TestTool", "{}");
    expect(result.isError).toBe(true);
    expect(result.output).toContain("boom");
  });

  it("plan mode denies mutating tools without ever calling askPermission", async () => {
    const askPermission = vi.fn();
    const handler = createToolCallHandler({
      registry: makeRegistry(),
      cwd: "/tmp",
      permissionMode: "plan",
      askPermission,
    });
    const result = await handler("TestTool", "{}");
    expect(askPermission).not.toHaveBeenCalled();
    expect(result.isError).toBe(true);
  });
});

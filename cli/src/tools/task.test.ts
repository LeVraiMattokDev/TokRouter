import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTaskTool } from "./task.js";
import type { ToolDefinition } from "./types.js";
import type { ToolRegistry } from "./registry.js";
import { ApiClient } from "../api/client.js";

function stubTool(name: string, overrides: Partial<ToolDefinition> = {}): ToolDefinition {
  return {
    name,
    description: `stub ${name}`,
    inputSchema: { type: "object", properties: {} },
    mutatesFilesystem: false,
    mutatesSystem: false,
    execute: vi.fn(async () => ({ output: `${name}-output` })),
    ...overrides,
  };
}

function fakeSSEResponse(chunks: string[]): Response {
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
  return new Response(body, { status: 200 });
}

describe("createTaskTool", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "tokcode-task-test-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("sends only the default read-only subset (Read/Glob/Grep) to the subagent's API call — not Bash, Write, or Task itself", async () => {
    const readTool = stubTool("Read");
    const bashTool = stubTool("Bash", { mutatesSystem: true, mutatesFilesystem: true });
    const globTool = stubTool("Glob");
    const grepTool = stubTool("Grep");
    const writeTool = stubTool("Write", { mutatesFilesystem: true });
    const fullRegistry: ToolRegistry = new Map([
      ["Read", readTool],
      ["Bash", bashTool],
      ["Glob", globTool],
      ["Grep", grepTool],
      ["Write", writeTool],
    ]);

    let sentToolNames: string[] = [];
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { tools?: Array<{ function: { name: string } }> };
        sentToolNames = (body.tools ?? []).map((t) => t.function.name);
        return fakeSSEResponse(['data: {"choices":[{"delta":{"content":"done"}}]}\n\n', "data: [DONE]\n\n"]);
      },
    });

    const task = createTaskTool({
      client,
      model: "test-model",
      permissionMode: "bypassPermissions",
      askPermission: vi.fn(),
      fullRegistry,
      agentDefinitions: new Map(),
      cwd: dir,
    });

    await task.execute({ description: "look around", prompt: "find things" }, { cwd: dir });

    expect(sentToolNames.sort()).toEqual(["Glob", "Grep", "Read"]);
    expect(sentToolNames).not.toContain("Task");
    expect(sentToolNames).not.toContain("Bash");
    expect(sentToolNames).not.toContain("Write");
  });

  it("returns the subagent's final assistant text as the tool result", async () => {
    const fullRegistry: ToolRegistry = new Map([["Read", stubTool("Read")]]);
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => fakeSSEResponse(['data: {"choices":[{"delta":{"content":"Summary: all good."}}]}\n\n', "data: [DONE]\n\n"]),
    });
    const task = createTaskTool({
      client,
      model: "test-model",
      permissionMode: "bypassPermissions",
      askPermission: vi.fn(),
      fullRegistry,
      agentDefinitions: new Map(),
      cwd: dir,
    });

    const result = await task.execute({ description: "summarize", prompt: "summarize the dir" }, { cwd: dir });
    expect(result.output).toBe("Summary: all good.");
  });

  it("uses a declared agent definition's tool subset and model instead of the default", async () => {
    const bashTool = stubTool("Bash", { mutatesSystem: true, mutatesFilesystem: true });
    const readTool = stubTool("Read");
    const fullRegistry: ToolRegistry = new Map([
      ["Bash", bashTool],
      ["Read", readTool],
    ]);

    let sentModel = "";
    let sentToolNames: string[] = [];
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string; tools?: Array<{ function: { name: string } }> };
        sentModel = body.model;
        sentToolNames = (body.tools ?? []).map((t) => t.function.name);
        return fakeSSEResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', "data: [DONE]\n\n"]);
      },
    });

    const task = createTaskTool({
      client,
      model: "parent-model",
      permissionMode: "bypassPermissions",
      askPermission: vi.fn(),
      fullRegistry,
      agentDefinitions: new Map([
        ["runner", { name: "runner", description: "runs commands", tools: ["Bash"], model: "subagent-model", systemPrompt: "You run things." }],
      ]),
      cwd: dir,
    });

    await task.execute({ description: "run it", prompt: "do the thing", subagent_type: "runner" }, { cwd: dir });
    expect(sentModel).toBe("subagent-model");
    expect(sentToolNames).toEqual(["Bash"]);
  });

  it("returns a clear error for an unknown subagent_type instead of falling through silently", async () => {
    const client = new ApiClient({ apiKey: "sk-tok-test", baseUrl: "http://example.invalid/api/v1", fetchImpl: vi.fn() });
    const task = createTaskTool({
      client,
      model: "test-model",
      permissionMode: "bypassPermissions",
      askPermission: vi.fn(),
      fullRegistry: new Map(),
      agentDefinitions: new Map(),
      cwd: dir,
    });

    const result = await task.execute({ description: "x", prompt: "y", subagent_type: "does-not-exist" }, { cwd: dir });
    expect(result.isError).toBe(true);
    expect(result.output).toContain("does-not-exist");
  });

  it("still routes each subagent tool call through askPermission — Task never bypasses the permission engine", async () => {
    const bashTool = stubTool("Bash", { mutatesSystem: true, mutatesFilesystem: true });
    const fullRegistry: ToolRegistry = new Map([["Bash", bashTool]]);
    let call = 0;
    const client = new ApiClient({
      apiKey: "sk-tok-test",
      baseUrl: "http://example.invalid/api/v1",
      fetchImpl: async () => {
        call += 1;
        if (call === 1) {
          return fakeSSEResponse([
            'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"Bash","arguments":"{}"}}]}}]}\n\n',
            "data: [DONE]\n\n",
          ]);
        }
        return fakeSSEResponse(['data: {"choices":[{"delta":{"content":"done"}}]}\n\n', "data: [DONE]\n\n"]);
      },
    });

    const askPermission = vi.fn().mockResolvedValue("deny");
    const task = createTaskTool({
      client,
      model: "test-model",
      permissionMode: "default",
      askPermission,
      fullRegistry,
      agentDefinitions: new Map([["runner", { name: "runner", description: "d", tools: ["Bash"], systemPrompt: "" }]]),
      cwd: dir,
    });

    await task.execute({ description: "x", prompt: "y", subagent_type: "runner" }, { cwd: dir });
    expect(askPermission).toHaveBeenCalledOnce();
    expect(bashTool.execute).not.toHaveBeenCalled();
  });
});

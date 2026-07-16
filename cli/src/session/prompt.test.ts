import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPrompt } from "./prompt.js";
import { addUserMessage, createSession, getSession } from "./session.js";
import { bus } from "../bus/bus.js";
import { BUILTIN_AGENTS, buildPromptAgent } from "../agent/agent.js";
import type { ToolDefinition } from "../tools/types.js";
import type { BusEvent } from "./types.js";
import { DONE, fakeClient, sseResponse, textChunk, toolChunk, usageChunk } from "../testing/fake-client.js";

let home: string;
const originalHome = process.env.HOME;
beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "tokcode-prompt-"));
  process.env.HOME = home;
});
afterAll(async () => {
  process.env.HOME = originalHome;
  await rm(home, { recursive: true, force: true });
});

const echoTool: ToolDefinition = {
  name: "echo",
  description: "renvoie son entrée",
  inputSchema: { type: "object", properties: { msg: { type: "string" } }, required: ["msg"], additionalProperties: false },
  mutatesFilesystem: false,
  mutatesSystem: false,
  execute: async (input) => ({ output: `echo:${(input as { msg: string }).msg}` }),
};

describe("runPrompt (boucle agentique en parts)", () => {
  it("streame le texte, exécute un outil, boucle, puis termine", async () => {
    const client = fakeClient([
      sseResponse([toolChunk("call_1", "echo", '{"msg":"hi"}'), usageChunk(10, 2, 0.001), DONE]),
      sseResponse([textChunk("Terminé."), usageChunk(3, 4, 0.002), DONE]),
    ]);
    const agent = buildPromptAgent({ config: BUILTIN_AGENTS.build, model: "m", tools: [echoTool], skills: [] });

    const info = await createSession("/prompt-test", "t");
    const dataObj = await getSession("/prompt-test", info.id);
    expect(dataObj).not.toBeNull();
    const data = dataObj!;

    const events: BusEvent[] = [];
    const off = bus.subscribe((e) => events.push(e));

    addUserMessage(data, [{ type: "text", text: "salut" }]);
    await runPrompt(data, "salut", { client, agent });
    off();

    const assistants = data.messages.filter((m) => m.info.role === "assistant");
    expect(assistants).toHaveLength(2);

    // 1ère étape : appel d'outil terminé avec la bonne sortie.
    const toolPart = assistants[0].parts.find((p) => p.type === "tool");
    expect(toolPart?.type === "tool" && toolPart.state.status).toBe("completed");
    expect(toolPart?.type === "tool" && toolPart.state.status === "completed" && toolPart.state.output).toBe("echo:hi");

    // 2ème étape : texte final.
    const finalText = assistants[1].parts.filter((p) => p.type === "text").map((p) => (p as { text: string }).text).join("");
    expect(finalText).toBe("Terminé.");

    // Coût cumulé sur les messages + événement idle final.
    const totalCost = assistants.reduce((sum, m) => sum + (m.info.role === "assistant" ? m.info.cost : 0), 0);
    expect(totalCost).toBeCloseTo(0.003, 6);
    expect(events.some((e) => e.type === "session.idle")).toBe(true);
    expect(events.some((e) => e.type === "message.part.updated")).toBe(true);
  });

  it("s'arrête si le modèle ne demande aucun outil", async () => {
    const client = fakeClient([sseResponse([textChunk("Bonjour."), usageChunk(1, 1, 0.0), DONE])]);
    const agent = buildPromptAgent({ config: BUILTIN_AGENTS.build, model: "m", tools: [echoTool], skills: [] });
    const info = await createSession("/prompt-test-2", "t");
    const data = (await getSession("/prompt-test-2", info.id))!;
    addUserMessage(data, [{ type: "text", text: "salut" }]);
    await runPrompt(data, "salut", { client, agent });
    const assistants = data.messages.filter((m) => m.info.role === "assistant");
    expect(assistants).toHaveLength(1);
    expect(assistants[0].info.role === "assistant" && assistants[0].info.time.completed).toBeTruthy();
  });
});

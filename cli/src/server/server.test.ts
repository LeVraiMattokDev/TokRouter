import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createTokServer, type TokServer } from "./server.js";
import { bus } from "../bus/bus.js";
import { BUILTIN_AGENTS, buildPromptAgent } from "../agent/agent.js";
import type { Runtime } from "../runtime.js";
import type { BusEvent } from "../session/types.js";
import { DONE, fakeClient, sseResponse, textChunk, usageChunk } from "../testing/fake-client.js";

let home: string;
let instance: TokServer;
const originalHome = process.env.HOME;

const agents = new Map([
  ["build", BUILTIN_AGENTS.build],
  ["plan", BUILTIN_AGENTS.plan],
]);

const runtime: Runtime = {
  client: fakeClient([sseResponse([textChunk("pong"), usageChunk(1, 1, 0.001), DONE])]),
  cwd: "/server-test",
  baseUrl: "http://test.local",
  apiKey: "k",
  defaultModel: "m",
  catalog: [],
  config: { model: "m" },
  agents,
  tools: [],
  skills: [],
  instructions: "",
  hooks: null,
  resolveAgent: (name, model) => buildPromptAgent({ config: agents.get(name) ?? BUILTIN_AGENTS.build, model: model ?? "m", tools: [], skills: [] }),
  supportsTools: () => true,
  close: async () => {},
};

beforeAll(async () => {
  home = await mkdtemp(join(tmpdir(), "tokcode-server-"));
  process.env.HOME = home;
  instance = await createTokServer(runtime).listen(0);
});
afterAll(async () => {
  process.env.HOME = originalHome;
  await instance.close();
  await rm(home, { recursive: true, force: true });
});

describe("serveur HTTP", () => {
  it("GET /app expose l'identité", async () => {
    const res = await fetch(`${instance.url}/app`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "tokcode", model: "m" });
  });

  it("GET /agent liste les agents build et plan", async () => {
    const agentsList = (await (await fetch(`${instance.url}/agent`)).json()) as Array<{ name: string }>;
    expect(agentsList.map((a) => a.name).sort()).toEqual(["build", "plan"]);
  });

  it("crée une session, la liste, poste un message et reçoit la réponse assistant", async () => {
    const created = (await (await fetch(`${instance.url}/session`, { method: "POST", body: JSON.stringify({ title: "t" }) })).json()) as { id: string };
    expect(created.id).toMatch(/^ses_/);

    const list = (await (await fetch(`${instance.url}/session`)).json()) as Array<{ id: string }>;
    expect(list.some((s) => s.id === created.id)).toBe(true);

    // On observe le bus : le POST doit produire des événements de parts pour cette session.
    const events: BusEvent[] = [];
    const off = bus.subscribe((e) => events.push(e));
    const assistant = (await (
      await fetch(`${instance.url}/session/${created.id}/message`, { method: "POST", body: JSON.stringify({ text: "ping", agent: "build" }) })
    ).json()) as { info: { role: string }; parts: Array<{ type: string; text?: string }> };
    off();

    const text = assistant.parts.filter((p) => p.type === "text").map((p) => p.text).join("");
    expect(text).toBe("pong");
    expect(events.some((e) => e.type === "message.part.updated")).toBe(true);
    expect(events.some((e) => e.type === "session.idle")).toBe(true);

    const messages = (await (await fetch(`${instance.url}/session/${created.id}/message`)).json()) as Array<{ info: { role: string } }>;
    expect(messages.map((m) => m.info.role)).toContain("user");
    expect(messages.map((m) => m.info.role)).toContain("assistant");
  });

  it("404 sur une route inconnue", async () => {
    expect((await fetch(`${instance.url}/nope`)).status).toBe(404);
  });
});

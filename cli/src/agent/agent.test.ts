import { describe, expect, it } from "vitest";
import { BUILTIN_AGENTS, buildPromptAgent, resolvePermission } from "./agent.js";
import type { ToolDefinition } from "../tools/types.js";

function tool(name: string, over: Partial<ToolDefinition> = {}): ToolDefinition {
  return {
    name,
    description: name,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    mutatesFilesystem: false,
    mutatesSystem: false,
    execute: async () => ({ output: "" }),
    ...over,
  };
}

const read = tool("Read");
const write = tool("Write", { mutatesFilesystem: true });
const bash = tool("Bash", { mutatesFilesystem: true, mutatesSystem: true });

describe("resolvePermission", () => {
  it("autorise toujours les outils en lecture", () => {
    expect(resolvePermission({ edit: "deny", bash: "deny" }, read)).toBe("allow");
  });
  it("applique la politique edit aux écritures et bash aux commandes", () => {
    expect(resolvePermission({ edit: "ask", bash: "deny" }, write)).toBe("ask");
    expect(resolvePermission({ edit: "ask", bash: "deny" }, bash)).toBe("deny");
  });
  it("défaut = ask quand non spécifié", () => {
    expect(resolvePermission(undefined, write)).toBe("ask");
  });
});

describe("buildPromptAgent", () => {
  it("plan (lecture seule) retire les outils mutants", () => {
    const agent = buildPromptAgent({ config: BUILTIN_AGENTS.plan, model: "m", tools: [read, write, bash], skills: [] });
    expect(agent.tools.map((t) => t.name)).toEqual(["Read"]);
    expect(agent.systemPrompt).toContain("MODE PLAN");
  });

  it("build garde tous les outils, mutations demandées", () => {
    const agent = buildPromptAgent({ config: BUILTIN_AGENTS.build, model: "m", tools: [read, write, bash], skills: [] });
    expect(agent.tools).toHaveLength(3);
    expect(agent.permissionFor(write)).toBe("ask");
    expect(agent.permissionFor(read)).toBe("allow");
  });

  it("respecte le filtre d'outils explicite (tools: {name:false})", () => {
    const config = { ...BUILTIN_AGENTS.build, tools: { Bash: false } };
    const agent = buildPromptAgent({ config, model: "m", tools: [read, write, bash], skills: [] });
    expect(agent.tools.map((t) => t.name)).not.toContain("Bash");
  });

  it("injecte les instructions du projet dans le prompt système", () => {
    const agent = buildPromptAgent({ config: BUILTIN_AGENTS.build, model: "m", tools: [], skills: [], instructions: "Toujours écrire en français." });
    expect(agent.systemPrompt).toContain("Toujours écrire en français.");
  });
});

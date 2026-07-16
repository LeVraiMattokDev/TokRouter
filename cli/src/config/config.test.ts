import { describe, expect, it } from "vitest";
import { mergeConfig, tokcodeConfigSchema } from "./config.js";

describe("mergeConfig", () => {
  it("le projet gagne sur le global, les maps agent fusionnent par clé", () => {
    const global = { model: "a", agent: { build: { temperature: 0.1 }, review: { model: "g" } } };
    const project = { model: "b", agent: { build: { model: "p" } } };
    const merged = mergeConfig(global, project);
    expect(merged.model).toBe("b");
    expect(merged.agent?.build).toEqual({ temperature: 0.1, model: "p" });
    expect(merged.agent?.review).toEqual({ model: "g" });
  });

  it("fusionne la politique de permission", () => {
    const merged = mergeConfig({ permission: { edit: "ask", bash: "ask" } }, { permission: { bash: "deny" } });
    expect(merged.permission).toEqual({ edit: "ask", bash: "deny" });
  });

  it("tolère des sources nulles", () => {
    expect(mergeConfig(null, null)).toEqual({});
  });
});

describe("tokcodeConfigSchema", () => {
  it("valide une config complète", () => {
    const parsed = tokcodeConfigSchema.safeParse({
      model: "openai/gpt-4o",
      permission: { edit: "ask" },
      agent: { build: { permission: { bash: "deny" } } },
      instructions: ["AGENTS.md"],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejette une valeur de permission inconnue", () => {
    const parsed = tokcodeConfigSchema.safeParse({ permission: { edit: "maybe" } });
    expect(parsed.success).toBe(false);
  });
});

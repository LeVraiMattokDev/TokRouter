import { describe, expect, it } from "vitest";
import { buildSystemPrompt } from "./system-prompt.js";

describe("buildSystemPrompt", () => {
  it("returns the base prompt unchanged when there are no skills", () => {
    const prompt = buildSystemPrompt([]);
    expect(prompt).not.toContain("Skills disponibles");
    expect(prompt).toContain("TokCode");
  });

  it("appends a name+description index of skills, never their full body", () => {
    const prompt = buildSystemPrompt([{ name: "demo", description: "A demo skill", path: "/x/SKILL.md" }]);
    expect(prompt).toContain("Skills disponibles");
    expect(prompt).toContain("demo");
    expect(prompt).toContain("A demo skill");
    expect(prompt).not.toContain("/x/SKILL.md");
  });
});

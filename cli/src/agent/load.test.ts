import { describe, expect, it } from "vitest";
import { parseAgentMarkdown } from "./load.js";

describe("parseAgentMarkdown", () => {
  it("lit le frontmatter et le corps comme prompt", () => {
    const raw = `---
description: Agent de revue
mode: subagent
readonly: true
model: openai/gpt-4o
temperature: 0.2
tools:
  Write: false
permission:
  bash: deny
---
Tu es un relecteur exigeant.`;
    const agent = parseAgentMarkdown("review", raw);
    expect(agent).toMatchObject({
      name: "review",
      description: "Agent de revue",
      mode: "subagent",
      readonly: true,
      model: "openai/gpt-4o",
      temperature: 0.2,
      tools: { Write: false },
      permission: { bash: "deny" },
    });
    expect(agent.prompt).toBe("Tu es un relecteur exigeant.");
  });

  it("défauts sains quand le frontmatter est minimal", () => {
    const agent = parseAgentMarkdown("helper", "corps seul");
    expect(agent.mode).toBe("all");
    expect(agent.readonly).toBe(false);
    expect(agent.name).toBe("helper");
  });
});

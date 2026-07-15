import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadAgentDefinitions } from "./agent-definitions.js";

describe("loadAgentDefinitions", () => {
  let projectDir: string;
  let homeDir: string;

  beforeEach(async () => {
    projectDir = await mkdtemp(join(tmpdir(), "tokcode-agents-project-"));
    homeDir = await mkdtemp(join(tmpdir(), "tokcode-agents-home-"));
  });

  afterEach(async () => {
    await rm(projectDir, { recursive: true, force: true });
    await rm(homeDir, { recursive: true, force: true });
  });

  it("parses tools as a YAML array", async () => {
    const dir = join(projectDir, ".tokcode", "agents");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "reviewer.md"), "---\nname: reviewer\ndescription: Reviews code\ntools:\n  - Read\n  - Grep\n---\nYou review code.");

    const agents = await loadAgentDefinitions(projectDir, homeDir);
    expect(agents.get("reviewer")).toEqual({
      name: "reviewer",
      description: "Reviews code",
      tools: ["Read", "Grep"],
      model: undefined,
      systemPrompt: "You review code.",
    });
  });

  it("parses tools as a comma-separated string", async () => {
    const dir = join(projectDir, ".tokcode", "agents");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "reviewer.md"), "---\nname: reviewer\ndescription: d\ntools: Read, Grep, Glob\n---\nbody");

    const agents = await loadAgentDefinitions(projectDir, homeDir);
    expect(agents.get("reviewer")?.tools).toEqual(["Read", "Grep", "Glob"]);
  });

  it("leaves tools undefined when omitted, so the caller applies its own default subset", async () => {
    const dir = join(projectDir, ".tokcode", "agents");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "generic.md"), "---\ndescription: d\n---\nbody");

    const agents = await loadAgentDefinitions(projectDir, homeDir);
    expect(agents.get("generic")?.tools).toBeUndefined();
  });

  it("captures an optional model override", async () => {
    const dir = join(projectDir, ".tokcode", "agents");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "reviewer.md"), "---\ndescription: d\nmodel: openai/gpt-4o\n---\nbody");

    const agents = await loadAgentDefinitions(projectDir, homeDir);
    expect(agents.get("reviewer")?.model).toBe("openai/gpt-4o");
  });

  it("skips a definition with malformed YAML instead of crashing the whole load", async () => {
    const dir = join(projectDir, ".tokcode", "agents");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "broken.md"), "---\ndescription: [unterminated\n---\nbody");
    await writeFile(join(dir, "fine.md"), "---\ndescription: ok\n---\nbody");

    const agents = await loadAgentDefinitions(projectDir, homeDir);
    expect(agents.has("broken")).toBe(false);
    expect(agents.get("fine")?.description).toBe("ok");
  });

  it("lets a project agent definition override a user one of the same name", async () => {
    const userDir = join(homeDir, ".tokcode", "agents");
    const projectAgentDir = join(projectDir, ".tokcode", "agents");
    await mkdir(userDir, { recursive: true });
    await mkdir(projectAgentDir, { recursive: true });
    await writeFile(join(userDir, "reviewer.md"), "---\ndescription: user version\n---\nbody");
    await writeFile(join(projectAgentDir, "reviewer.md"), "---\ndescription: project version\n---\nbody");

    const agents = await loadAgentDefinitions(projectDir, homeDir);
    expect(agents.get("reviewer")?.description).toBe("project version");
  });
});

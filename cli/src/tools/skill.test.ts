import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSkillTool, loadSkillIndex } from "./skill.js";

describe("loadSkillIndex", () => {
  let projectDir: string;
  let homeDir: string;

  beforeEach(async () => {
    projectDir = await mkdtemp(join(tmpdir(), "tokcode-skill-project-"));
    homeDir = await mkdtemp(join(tmpdir(), "tokcode-skill-home-"));
  });

  afterEach(async () => {
    await rm(projectDir, { recursive: true, force: true });
    await rm(homeDir, { recursive: true, force: true });
  });

  it("indexes name + description from SKILL.md frontmatter without loading the body", async () => {
    const skillDir = join(projectDir, ".tokcode", "skills", "demo");
    await mkdir(skillDir, { recursive: true });
    await writeFile(join(skillDir, "SKILL.md"), "---\nname: demo\ndescription: A demo skill\n---\nFull instructions here.");

    const index = await loadSkillIndex(projectDir, homeDir);
    expect(index).toEqual([{ name: "demo", description: "A demo skill", path: join(skillDir, "SKILL.md") }]);
  });

  it("falls back to the directory name when frontmatter omits name", async () => {
    const skillDir = join(projectDir, ".tokcode", "skills", "fallback-name");
    await mkdir(skillDir, { recursive: true });
    await writeFile(join(skillDir, "SKILL.md"), "---\ndescription: no name given\n---\nbody");

    const index = await loadSkillIndex(projectDir, homeDir);
    expect(index[0].name).toBe("fallback-name");
  });

  it("ignores a directory with no SKILL.md, instead of crashing", async () => {
    await mkdir(join(projectDir, ".tokcode", "skills", "not-a-skill"), { recursive: true });
    const index = await loadSkillIndex(projectDir, homeDir);
    expect(index).toEqual([]);
  });

  it("lets a project skill override a user skill of the same name", async () => {
    const userSkillDir = join(homeDir, ".tokcode", "skills", "shared");
    const projectSkillDir = join(projectDir, ".tokcode", "skills", "shared");
    await mkdir(userSkillDir, { recursive: true });
    await mkdir(projectSkillDir, { recursive: true });
    await writeFile(join(userSkillDir, "SKILL.md"), "---\nname: shared\ndescription: user version\n---\nuser body");
    await writeFile(join(projectSkillDir, "SKILL.md"), "---\nname: shared\ndescription: project version\n---\nproject body");

    const index = await loadSkillIndex(projectDir, homeDir);
    expect(index).toEqual([{ name: "shared", description: "project version", path: join(projectSkillDir, "SKILL.md") }]);
  });
});

describe("createSkillTool", () => {
  let projectDir: string;

  beforeEach(async () => {
    projectDir = await mkdtemp(join(tmpdir(), "tokcode-skill-tool-"));
  });

  afterEach(async () => {
    await rm(projectDir, { recursive: true, force: true });
  });

  it("loads the full body on demand when invoked with the exact skill name", async () => {
    const skillDir = join(projectDir, "demo");
    await mkdir(skillDir, { recursive: true });
    await writeFile(join(skillDir, "SKILL.md"), "---\nname: demo\ndescription: A demo skill\n---\nFull instructions here.");

    const tool = createSkillTool([{ name: "demo", description: "A demo skill", path: join(skillDir, "SKILL.md") }]);
    const result = await tool.execute({ name: "demo" }, { cwd: projectDir });
    expect(result.output).toBe("Full instructions here.");
    expect(result.isError).toBeUndefined();
  });

  it("returns a clear error for an unknown skill name instead of throwing", async () => {
    const tool = createSkillTool([{ name: "demo", description: "d", path: "/nonexistent/SKILL.md" }]);
    const result = await tool.execute({ name: "does-not-exist" }, { cwd: projectDir });
    expect(result.isError).toBe(true);
    expect(result.output).toContain("Skill inconnu");
  });

  it("embeds the name+description index in the tool's own description for progressive disclosure", () => {
    const tool = createSkillTool([{ name: "demo", description: "A demo skill", path: "x" }]);
    expect(tool.description).toContain("demo");
    expect(tool.description).toContain("A demo skill");
  });
});

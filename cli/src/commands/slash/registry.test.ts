import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { expandSlashCommand, loadSlashCommands, parseSlashInvocation, type SlashCommand } from "./registry.js";

describe("expandSlashCommand (pure)", () => {
  function cmd(template: string): SlashCommand {
    return { name: "test", description: "", template, source: "project" };
  }

  it("substitutes $ARGUMENTS with the full argument string", () => {
    expect(expandSlashCommand(cmd("Review: $ARGUMENTS"), "PR #42")).toBe("Review: PR #42");
  });

  it("substitutes positional $1/$2 from whitespace-separated arguments", () => {
    expect(expandSlashCommand(cmd("From $1 to $2"), "a b")).toBe("From a to b");
  });

  it("leaves an unmatched $N as literal text rather than silently dropping it", () => {
    expect(expandSlashCommand(cmd("Value: $2"), "only-one")).toBe("Value: $2");
  });

  it("does not corrupt $10 by first replacing $1 (single regex pass, not sequential replace)", () => {
    const args = Array.from({ length: 10 }, (_, i) => `arg${i + 1}`).join(" ");
    expect(expandSlashCommand(cmd("$10"), args)).toBe("arg10");
  });

  it("handles a template with no placeholders unchanged", () => {
    expect(expandSlashCommand(cmd("Just do the thing."), "ignored")).toBe("Just do the thing.");
  });
});

describe("parseSlashInvocation", () => {
  it("splits the command name from its arguments", () => {
    expect(parseSlashInvocation("/review PR #42")).toEqual({ name: "review", args: "PR #42" });
  });

  it("returns empty args when none are given", () => {
    expect(parseSlashInvocation("/hello")).toEqual({ name: "hello", args: "" });
  });

  it("returns null for text that isn't a slash invocation", () => {
    expect(parseSlashInvocation("hello there")).toBeNull();
    expect(parseSlashInvocation("")).toBeNull();
  });
});

describe("loadSlashCommands", () => {
  let projectDir: string;
  let homeDir: string;

  beforeEach(async () => {
    projectDir = await mkdtemp(join(tmpdir(), "tokcode-slash-project-"));
    homeDir = await mkdtemp(join(tmpdir(), "tokcode-slash-home-"));
  });

  afterEach(async () => {
    await rm(projectDir, { recursive: true, force: true });
    await rm(homeDir, { recursive: true, force: true });
  });

  it("loads a command from frontmatter + body", async () => {
    const dir = join(projectDir, ".tokcode", "commands");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "review.md"), "---\ndescription: Review a PR\nargument-hint: <pr-number>\n---\nReview PR $ARGUMENTS carefully.");

    const commands = await loadSlashCommands(projectDir, homeDir);
    expect(commands.get("review")).toEqual({
      name: "review",
      description: "Review a PR",
      argumentHint: "<pr-number>",
      template: "Review PR $ARGUMENTS carefully.",
      source: "project",
    });
  });

  it("defaults description when frontmatter omits it, rather than failing to load the command", async () => {
    const dir = join(projectDir, ".tokcode", "commands");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "noop.md"), "Just do nothing special.");

    const commands = await loadSlashCommands(projectDir, homeDir);
    expect(commands.get("noop")?.description).toBe("(pas de description)");
  });

  it("skips a command file with malformed YAML frontmatter instead of crashing the whole load", async () => {
    const dir = join(projectDir, ".tokcode", "commands");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "broken.md"), "---\ndescription: [unterminated\n---\nbody");
    await writeFile(join(dir, "fine.md"), "---\ndescription: ok\n---\nbody");

    const commands = await loadSlashCommands(projectDir, homeDir);
    expect(commands.has("broken")).toBe(false);
    expect(commands.get("fine")?.description).toBe("ok");
  });

  it("lets a project command override a user command of the same name", async () => {
    const userDir = join(homeDir, ".tokcode", "commands");
    const projectCmdDir = join(projectDir, ".tokcode", "commands");
    await mkdir(userDir, { recursive: true });
    await mkdir(projectCmdDir, { recursive: true });
    await writeFile(join(userDir, "hello.md"), "---\ndescription: user version\n---\nfrom user");
    await writeFile(join(projectCmdDir, "hello.md"), "---\ndescription: project version\n---\nfrom project");

    const commands = await loadSlashCommands(projectDir, homeDir);
    expect(commands.get("hello")?.description).toBe("project version");
  });

  it("returns an empty map when no commands directories exist", async () => {
    const commands = await loadSlashCommands(projectDir, homeDir);
    expect(commands.size).toBe(0);
  });
});

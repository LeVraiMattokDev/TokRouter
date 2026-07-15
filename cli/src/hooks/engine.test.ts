import { describe, expect, it } from "vitest";
import { hookMatches, parseHookOutput, runHooks } from "./engine.js";

describe("hookMatches (pure)", () => {
  it("matches any tool when no matcher is set", () => {
    expect(hookMatches({ command: "x" }, "Bash")).toBe(true);
    expect(hookMatches({ command: "x" }, undefined)).toBe(true);
  });

  it("matches the tool name against the matcher as a regex", () => {
    expect(hookMatches({ command: "x", matcher: "^Bash$" }, "Bash")).toBe(true);
    expect(hookMatches({ command: "x", matcher: "^Bash$" }, "Write")).toBe(false);
  });

  it("never matches (rather than throwing) on an invalid regex matcher", () => {
    expect(hookMatches({ command: "x", matcher: "(unterminated" }, "Bash")).toBe(false);
  });

  it("does not match when a matcher is set but no tool name is given (e.g. UserPromptSubmit)", () => {
    expect(hookMatches({ command: "x", matcher: "^Bash$" }, undefined)).toBe(false);
  });
});

describe("parseHookOutput (pure)", () => {
  it("parses a valid block decision with a reason", () => {
    expect(parseHookOutput('{"decision":"block","reason":"nope"}')).toEqual({ decision: "block", reason: "nope" });
  });

  it("parses a valid approve decision without a reason", () => {
    expect(parseHookOutput('{"decision":"approve"}')).toEqual({ decision: "approve", reason: undefined });
  });

  it("returns null for empty stdout — no opinion, not a crash", () => {
    expect(parseHookOutput("")).toBeNull();
    expect(parseHookOutput("   \n")).toBeNull();
  });

  it("returns null for malformed JSON instead of throwing", () => {
    expect(parseHookOutput("{not json")).toBeNull();
  });

  it("returns null for a decision value that isn't block/approve", () => {
    expect(parseHookOutput('{"decision":"maybe"}')).toBeNull();
  });

  it("returns null when the JSON is valid but has no decision field", () => {
    expect(parseHookOutput('{"foo":"bar"}')).toBeNull();
  });
});

describe("runHooks (real trivial spawns — deterministic, no network, no cost)", () => {
  it("returns null when no hooks are configured for the event", async () => {
    expect(await runHooks(null, "PreToolUse", "Bash", {}, process.cwd())).toBeNull();
    expect(await runHooks({}, "PreToolUse", "Bash", {}, process.cwd())).toBeNull();
  });

  it("runs a matching hook and returns its decision", async () => {
    const decision = await runHooks(
      { PreToolUse: [{ command: `node -e "console.log(JSON.stringify({decision:'block',reason:'no'}))"` }] },
      "PreToolUse",
      "Bash",
      {},
      process.cwd(),
    );
    expect(decision).toEqual({ decision: "block", reason: "no" });
  });

  it("skips a hook whose matcher doesn't match the tool name", async () => {
    const decision = await runHooks(
      { PreToolUse: [{ matcher: "^Write$", command: `node -e "console.log(JSON.stringify({decision:'block'}))"` }] },
      "PreToolUse",
      "Bash",
      {},
      process.cwd(),
    );
    expect(decision).toBeNull();
  });

  it("treats a non-zero exit code as no opinion, never a block or approve by accident", async () => {
    const decision = await runHooks(
      { PreToolUse: [{ command: `node -e "console.log(JSON.stringify({decision:'block'})); process.exit(1)"` }] },
      "PreToolUse",
      "Bash",
      {},
      process.cwd(),
    );
    expect(decision).toBeNull();
  });

  it("falls through to the next hook when the first has no opinion", async () => {
    const decision = await runHooks(
      {
        PreToolUse: [
          { command: `node -e "process.exit(1)"` },
          { command: `node -e "console.log(JSON.stringify({decision:'approve'}))"` },
        ],
      },
      "PreToolUse",
      "Bash",
      {},
      process.cwd(),
    );
    expect(decision).toEqual({ decision: "approve", reason: undefined });
  });

  it("passes the event payload to the hook via stdin", async () => {
    const decision = await runHooks(
      {
        PreToolUse: [
          {
            command: `node -e "let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const p=JSON.parse(d);console.log(JSON.stringify({decision:'block',reason:p.toolName}))})"`,
          },
        ],
      },
      "PreToolUse",
      "Bash",
      { command: "ls" },
      process.cwd(),
    );
    expect(decision).toEqual({ decision: "block", reason: "Bash" });
  });
});

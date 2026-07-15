import { describe, expect, it } from "vitest";
import { decide, isValidPermissionMode, type PermissionMode } from "./engine.js";

const READ_ONLY = { mutatesFilesystem: false, mutatesSystem: false };
const FILE_MUTATING = { mutatesFilesystem: true, mutatesSystem: false }; // Write, Edit
const SYSTEM_MUTATING = { mutatesFilesystem: true, mutatesSystem: true }; // Bash

describe("decide", () => {
  it("always allows read-only tools regardless of mode", () => {
    const modes: PermissionMode[] = ["default", "acceptEdits", "plan", "bypassPermissions"];
    for (const mode of modes) {
      expect(decide(mode, READ_ONLY)).toBe("allow");
    }
  });

  // Table exhaustive : (mode x type de mutation) -> décision attendue.
  const cases: Array<[PermissionMode, typeof FILE_MUTATING, "allow" | "deny" | "ask"]> = [
    ["default", FILE_MUTATING, "ask"],
    ["default", SYSTEM_MUTATING, "ask"],
    ["acceptEdits", FILE_MUTATING, "allow"],
    ["acceptEdits", SYSTEM_MUTATING, "ask"],
    ["plan", FILE_MUTATING, "deny"],
    ["plan", SYSTEM_MUTATING, "deny"],
    ["bypassPermissions", FILE_MUTATING, "allow"],
    ["bypassPermissions", SYSTEM_MUTATING, "allow"],
  ];

  it.each(cases)("mode=%s, tool=%o -> %s", (mode, tool, expected) => {
    expect(decide(mode, tool)).toBe(expected);
  });

  it("plan mode is a hard deny, never merely 'ask' — the safety boundary must not be bypassable via a prompt", () => {
    expect(decide("plan", FILE_MUTATING)).toBe("deny");
    expect(decide("plan", SYSTEM_MUTATING)).toBe("deny");
  });
});

describe("isValidPermissionMode", () => {
  it("accepts the four known modes", () => {
    expect(isValidPermissionMode("default")).toBe(true);
    expect(isValidPermissionMode("acceptEdits")).toBe(true);
    expect(isValidPermissionMode("plan")).toBe(true);
    expect(isValidPermissionMode("bypassPermissions")).toBe(true);
  });

  it("rejects anything else", () => {
    expect(isValidPermissionMode("yolo")).toBe(false);
    expect(isValidPermissionMode("")).toBe(false);
    expect(isValidPermissionMode("Default")).toBe(false);
  });
});

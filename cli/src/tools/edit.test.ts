import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyEdit, editTool, previewEditDiff } from "./edit.js";

describe("applyEdit (pure)", () => {
  it("replaces a single exact occurrence", () => {
    const result = applyEdit("const a = 1;\nconst b = 2;", "const a = 1;", "const a = 100;");
    expect(result).toEqual({ result: "const a = 100;\nconst b = 2;" });
  });

  it("errors clearly when old_string is not found, rather than guessing", () => {
    const result = applyEdit("hello world", "goodbye", "hi");
    expect(result).toEqual({ error: expect.stringContaining("introuvable") });
  });

  it("errors clearly when old_string is ambiguous (multiple matches), rather than picking one arbitrarily", () => {
    const result = applyEdit("foo\nfoo\nfoo", "foo", "bar");
    expect(result).toEqual({ error: expect.stringContaining("3 fois") });
  });

  it("errors when old_string and new_string are identical (nothing to change)", () => {
    const result = applyEdit("same", "same", "same");
    expect(result).toEqual({ error: expect.stringContaining("identiques") });
  });
});

describe("editTool.execute", () => {
  let dir: string;
  let filePath: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "tokcode-edit-test-"));
    filePath = join(dir, "file.txt");
    await writeFile(filePath, "hello world\n", "utf8");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("writes the replaced content to disk on success", async () => {
    const result = await editTool.execute({ file_path: "file.txt", old_string: "hello", new_string: "goodbye" }, { cwd: dir });
    expect(result.isError).toBeUndefined();
    expect(await readFile(filePath, "utf8")).toBe("goodbye world\n");
  });

  it("does not touch the file when old_string is ambiguous", async () => {
    await writeFile(filePath, "x\nx\n", "utf8");
    const result = await editTool.execute({ file_path: "file.txt", old_string: "x", new_string: "y" }, { cwd: dir });
    expect(result.isError).toBe(true);
    expect(await readFile(filePath, "utf8")).toBe("x\nx\n");
  });

  it("reports a clear error for a missing file instead of throwing", async () => {
    const result = await editTool.execute({ file_path: "does-not-exist.txt", old_string: "a", new_string: "b" }, { cwd: dir });
    expect(result.isError).toBe(true);
    expect(result.output).toContain("Impossible de lire");
  });
});

describe("previewEditDiff", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "tokcode-edit-preview-test-"));
    await writeFile(join(dir, "file.txt"), "hello world\n", "utf8");
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("produces a unified diff for a valid edit, without writing anything", async () => {
    const diff = await previewEditDiff("file.txt", "hello", "goodbye", dir);
    expect(diff).toContain("-hello world");
    expect(diff).toContain("+goodbye world");
    expect(await readFile(join(dir, "file.txt"), "utf8")).toBe("hello world\n");
  });

  it("returns a readable message instead of a diff when the file doesn't exist", async () => {
    const diff = await previewEditDiff("nope.txt", "a", "b", dir);
    expect(diff).toContain("introuvable");
  });
});

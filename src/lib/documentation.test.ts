import { describe, expect, it } from "vitest";
import { metadataBoolean, parseFrontmatter } from "./documentation";

describe("parseFrontmatter", () => {
  it("de-quotes string values", () => {
    const { metadata, content } = parseFrontmatter(
      '---\ntitle: "Bien démarrer"\n---\n\n# Bien démarrer\n',
    );
    expect(metadata.title).toBe("Bien démarrer");
    expect(content).toBe("# Bien démarrer\n");
  });

  it("returns content untouched when there is no frontmatter", () => {
    const { metadata, content } = parseFrontmatter("# Just a doc\n");
    expect(metadata).toEqual({});
    expect(content).toBe("# Just a doc\n");
  });

  it("parses CRLF frontmatter without leaking metadata into the summary", () => {
    const { metadata, content } = parseFrontmatter(
      '---\r\ntitle: "Getting started"\r\nlocale: "en"\r\norder: 3\r\n---\r\n\r\n# Getting started\r\n',
    );
    expect(metadata).toMatchObject({ title: "Getting started", locale: "en", order: 3 });
    expect(content).toBe("# Getting started\n");
  });
});

describe("metadataBoolean (regression: admin unpublishing a doc must actually unpublish it)", () => {
  it("reads a JSON-parsed boolean false correctly", () => {
    // `published: false` in frontmatter is JSON.parse'd into the *boolean*
    // `false`, not the string "false" — a naive `!== "false"` comparison
    // would silently treat this as published (see git history for the bug).
    const { metadata } = parseFrontmatter("---\npublished: false\n---\ncontent");
    expect(metadataBoolean(metadata.published, true)).toBe(false);
  });

  it("reads a JSON-parsed boolean true correctly", () => {
    const { metadata } = parseFrontmatter("---\npublished: true\n---\ncontent");
    expect(metadataBoolean(metadata.published, false)).toBe(true);
  });

  it("falls back to the default when the field is absent", () => {
    const { metadata } = parseFrontmatter("---\ntitle: \"x\"\n---\ncontent");
    expect(metadataBoolean(metadata.published, true)).toBe(true);
    expect(metadataBoolean(metadata.published, false)).toBe(false);
  });
});

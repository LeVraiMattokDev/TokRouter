import { describe, expect, it } from "vitest";
import { renderGeneratedFile } from "./file-render";
import {
  FILE_OUTPUT_SYSTEM_PROMPT,
  normalizeGeneratedFilename,
  parseGeneratedFileBlocks,
  splitGeneratedFileSegments,
} from "./generated-files";

describe("normalizeGeneratedFilename", () => {
  it("accepts a supported extension", () => {
    expect(normalizeGeneratedFilename("rapport.pdf")).toEqual({
      filename: "rapport.pdf",
      extension: "pdf",
    });
    expect(normalizeGeneratedFilename("  Données 2026.CSV ")).toEqual({
      filename: "Données 2026.csv",
      extension: "csv",
    });
  });

  it("rejects an unsupported or missing extension", () => {
    expect(normalizeGeneratedFilename("script.sh")).toBeNull();
    expect(normalizeGeneratedFilename("archive.zip")).toBeNull();
    expect(normalizeGeneratedFilename("sans-extension")).toBeNull();
    expect(normalizeGeneratedFilename(".pdf")).toBeNull();
  });

  it("never lets a model write a path", () => {
    expect(normalizeGeneratedFilename("../../etc/passwd.txt")).toEqual({
      filename: "passwd.txt",
      extension: "txt",
    });
    expect(normalizeGeneratedFilename("C:\\Windows\\notes.md")).toEqual({
      filename: "notes.md",
      extension: "md",
    });
  });
});

describe("splitGeneratedFileSegments", () => {
  it("separates prose from a file block", () => {
    const segments = splitGeneratedFileSegments(
      ["Voici le document.", "", "```tokfile:rapport.pdf", "# Titre", "Contenu", "```", "", "Bonne lecture."].join("\n"),
    );
    expect(segments).toHaveLength(3);
    expect(segments[0]).toMatchObject({ type: "text" });
    expect(segments[1]).toMatchObject({
      type: "file",
      filename: "rapport.pdf",
      content: "# Titre\nContenu",
      complete: true,
    });
    expect(segments[2]).toMatchObject({ type: "text" });
  });

  it("marks a block still being streamed as incomplete", () => {
    const segments = splitGeneratedFileSegments("```tokfile:notes.md\n# En cours");
    expect(segments).toEqual([
      { type: "file", filename: "notes.md", extension: "md", content: "# En cours", complete: false },
    ]);
  });

  it("leaves an unsupported extension as plain text", () => {
    const text = "```tokfile:script.sh\necho hello\n```";
    expect(splitGeneratedFileSegments(text)).toEqual([{ type: "text", text }]);
  });

  it("keeps ordinary code fences untouched", () => {
    const text = "```python\nprint('hi')\n```";
    expect(splitGeneratedFileSegments(text)).toEqual([{ type: "text", text }]);
  });

  it("handles several files in one answer", () => {
    const blocks = parseGeneratedFileBlocks(
      [
        "```tokfile:a.csv",
        "x,y",
        "```",
        "et aussi",
        "```tokfile:b.json",
        '{"ok":true}',
        "```",
      ].join("\n"),
    );
    expect(blocks.map((b) => b.filename)).toEqual(["a.csv", "b.json"]);
    expect(blocks[1].content).toBe('{"ok":true}');
  });

  it("ignores an incomplete block when collecting downloadable files", () => {
    expect(parseGeneratedFileBlocks("```tokfile:notes.md\nen cours")).toEqual([]);
  });
});

describe("renderGeneratedFile", () => {
  it("renders a PDF for the pdf extension", () => {
    const { bytes, mimeType } = renderGeneratedFile({
      filename: "rapport.pdf",
      extension: "pdf",
      content: "# Titre\n\nUn paragraphe.",
    });
    expect(mimeType).toBe("application/pdf");
    expect(Buffer.from(bytes.slice(0, 5)).toString("latin1")).toBe("%PDF-");
  });

  it("writes text formats verbatim", () => {
    const { bytes, mimeType } = renderGeneratedFile({
      filename: "data.csv",
      extension: "csv",
      content: "nom,montant\nBob,12",
    });
    expect(mimeType).toContain("text/csv");
    expect(Buffer.from(bytes).toString("utf8")).toBe("nom,montant\nBob,12");
  });

  it("refuses an extension outside the allow-list", () => {
    expect(() =>
      renderGeneratedFile({ filename: "x.sh", extension: "sh", content: "rm -rf /" }),
    ).toThrow("UNSUPPORTED_FORMAT");
  });
});

describe("FILE_OUTPUT_SYSTEM_PROMPT", () => {
  it("documents the exact syntax the parser understands", () => {
    // La consigne donnée au modèle et le parseur doivent rester d'accord :
    // l'exemple du prompt est relu ici par le parseur lui-même.
    const example = FILE_OUTPUT_SYSTEM_PROMPT.slice(
      FILE_OUTPUT_SYSTEM_PROMPT.indexOf("```tokfile:"),
    );
    const blocks = parseGeneratedFileBlocks(example);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].filename).toBe("rapport.pdf");
  });
});

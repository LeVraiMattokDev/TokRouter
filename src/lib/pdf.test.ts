import { describe, expect, it } from "vitest";
import { PDFParse } from "pdf-parse";
import { pdfString, renderMarkdownToPdf, stripInlineMarkdown, textWidth, wrapText } from "./pdf";

async function readBack(bytes: Uint8Array) {
  const parser = new PDFParse({ data: Buffer.from(bytes) });
  try {
    const result = await parser.getText();
    return { text: result.text, pages: result.pages?.length ?? 0 };
  } finally {
    await parser.destroy();
  }
}

describe("renderMarkdownToPdf", () => {
  it("produces a PDF that pdf-parse can read back", async () => {
    const bytes = renderMarkdownToPdf(
      ["# Rapport", "", "Première ligne du rapport.", "", "- point un", "- point deux"].join("\n"),
      { title: "Rapport" },
    );
    expect(Buffer.from(bytes.slice(0, 5)).toString("latin1")).toBe("%PDF-");
    const { text } = await readBack(bytes);
    expect(text).toContain("Rapport");
    expect(text).toContain("point un");
    expect(text).toContain("point deux");
  });

  it("keeps accented French text intact through WinAnsi encoding", async () => {
    const bytes = renderMarkdownToPdf("Créé à Genève : coût très élevé (€).");
    const { text } = await readBack(bytes);
    expect(text).toContain("Créé à Genève");
    expect(text).toContain("coût très élevé");
  });

  it("paginates long documents instead of overflowing a single page", async () => {
    const long = Array.from({ length: 200 }, (_, i) => `Paragraphe numéro ${i + 1}.`).join("\n\n");
    const { pages } = await readBack(renderMarkdownToPdf(long));
    expect(pages).toBeGreaterThan(1);
  });

  it("escapes parentheses and backslashes so the file stays valid", async () => {
    const { text } = await readBack(renderMarkdownToPdf("Test (avec) des \\ parenthèses)"));
    expect(text).toContain("(avec)");
  });
});

describe("wrapText", () => {
  it("never returns a line wider than the requested width", () => {
    const source =
      "Un texte suffisamment long pour être coupé en plusieurs lignes par le moteur de rendu du PDF.";
    for (const line of wrapText(source, "regular", 11, 200)) {
      expect(textWidth(line, "regular", 11)).toBeLessThanOrEqual(200);
    }
  });

  it("breaks a single word longer than the line", () => {
    const lines = wrapText("a".repeat(200), "regular", 11, 100);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(textWidth(line, "regular", 11)).toBeLessThanOrEqual(100);
    }
  });
});

describe("pdfString", () => {
  it("escapes PDF delimiters", () => {
    expect(pdfString("a(b)c\\d")).toBe("a\\(b\\)c\\\\d");
  });

  it("writes non-ASCII characters as octal WinAnsi codes", () => {
    expect(pdfString("é")).toBe("\\351");
    expect(pdfString("€")).toBe("\\200");
  });

  it("transliterates characters WinAnsi cannot represent", () => {
    expect(pdfString("😀")).toBe("?");
  });
});

describe("stripInlineMarkdown", () => {
  it("removes emphasis markers while keeping the text", () => {
    expect(stripInlineMarkdown("un **mot** et `du code`")).toBe("un mot et du code");
    expect(stripInlineMarkdown("un *mot* isolé")).toBe("un mot isolé");
  });

  it("keeps link targets readable", () => {
    expect(stripInlineMarkdown("[TokRouter](https://tokrouter.com)")).toBe(
      "TokRouter (https://tokrouter.com)",
    );
  });
});

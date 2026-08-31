import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { isImage, prepareAttachment } from "./attachments";

function fakeFile(type: string): File {
  return new File(["x"], "f", { type });
}

describe("isImage", () => {
  it("accepts any image MIME type, not just PNG", () => {
    expect(isImage(fakeFile("image/png"))).toBe(true);
    expect(isImage(fakeFile("image/jpeg"))).toBe(true);
    expect(isImage(fakeFile("image/webp"))).toBe(true);
    expect(isImage(fakeFile("image/gif"))).toBe(true);
  });

  it("rejects non-image types", () => {
    expect(isImage(fakeFile("application/pdf"))).toBe(false);
    expect(isImage(fakeFile("text/plain"))).toBe(false);
  });
});

// PDF avec une vraie couche de texte ("Hello TokRouter PDF test content for extraction").
const TEXT_PDF_BASE64 =
  "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA2MTIgNzkyXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggNzggPj4Kc3RyZWFtCkJUIC9GMSAyNCBUZiA3MiA3MDAgVGQgKEhlbGxvIFRva1JvdXRlciBQREYgdGVzdCBjb250ZW50IGZvciBleHRyYWN0aW9uKSBUaiBFVAplbmRzdHJlYW0KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKMDAwMDAwMDI0MSAwMDAwMCBuIAowMDAwMDAwMzExIDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKNDM5CiUlRU9G";

// PDF valide mais sans aucune couche de texte (juste un rectangle dessiné) —
// simule un scan / une page image.
const TEXTLESS_PDF_BASE64 =
  "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAyMDAgMjAwXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggMjcgPj4Kc3RyZWFtCjEgMCAwIFJHIDEwIDEwIDEwMCAxMDAgcmUgUwplbmRzdHJlYW0KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKMDAwMDAwMDI0MSAwMDAwMCBuIAowMDAwMDAwMzExIDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKMzg4CiUlRU9G";

function pdfFile(base64: string, name = "doc.pdf"): File {
  const bytes = Buffer.from(base64, "base64");
  return new File([bytes], name, { type: "application/pdf" });
}

function toArrayBuffer(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

describe("prepareAttachment - PDF handling", () => {
  it("extracts real text and never renders images when text is present", async () => {
    const result = await prepareAttachment(pdfFile(TEXT_PDF_BASE64), {
      modelSupportsImages: true,
    });
    expect(result.extractedText).toContain("Hello TokRouter PDF test content");
    expect(result.imageParts).toBeUndefined();
  });

  it("falls back to page screenshots for a textless PDF when the model supports vision", async () => {
    const result = await prepareAttachment(pdfFile(TEXTLESS_PDF_BASE64), {
      modelSupportsImages: true,
    });
    expect(result.imageParts).toBeDefined();
    expect(result.imageParts!.length).toBeGreaterThan(0);
    expect(result.imageParts![0].type).toBe("image_url");
    expect(result.imageParts![0].image_url.url).toMatch(/^data:image\/png;base64,/);
  });

  it("does not render images for a textless PDF when the model has no vision support", async () => {
    const result = await prepareAttachment(pdfFile(TEXTLESS_PDF_BASE64), {
      modelSupportsImages: false,
    });
    // pdf-parse always emits a short page marker (e.g. "-- 1 of 1 --") even
    // for a page with no real text, so extractedText won't be empty — the
    // real guarantee under test is that no image fallback happens here.
    expect(result.imageParts).toBeUndefined();
    expect(result.extractedText.length).toBeLessThan(50);
  });
});

describe("prepareAttachment - broad file support", () => {
  it("reads source files even when the browser provides no MIME type", async () => {
    const file = new File(["export const answer = 42;"], "answer.ts", { type: "" });
    const result = await prepareAttachment(file);
    expect(result.extractedText).toContain("answer = 42");
  });

  it("extracts text from DOCX containers", async () => {
    const zip = new JSZip();
    zip.file("word/document.xml", "<w:document><w:body><w:p><w:r><w:t>Bonjour depuis Word</w:t></w:r></w:p></w:body></w:document>");
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = new File([toArrayBuffer(bytes)], "document.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const result = await prepareAttachment(file);
    expect(result.extractedText).toBe("Bonjour depuis Word");
  });

  it("lists ZIP entries and includes safe text excerpts", async () => {
    const zip = new JSZip();
    zip.file("src/index.js", "console.log('TokRouter');");
    zip.file("assets/blob.bin", new Uint8Array([0, 1, 2]));
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const result = await prepareAttachment(new File([toArrayBuffer(bytes)], "project.zip", { type: "application/zip" }));
    expect(result.extractedText).toContain("src/index.js");
    expect(result.extractedText).toContain("console.log");
  });

  it("explains unsupported binary files instead of pretending to parse them", async () => {
    const result = await prepareAttachment(new File([new Uint8Array([0, 1, 2])], "sample.bin"));
    expect(result.extractedText).toContain("Fichier binaire joint");
    expect(result.extractedText).toContain("n'est pas extractible automatiquement");
  });
});

describe("prepareAttachment - archive bombs", () => {
  /**
   * Assez au-dessus du plafond par entrée (10 Mo) pour le déclencher à coup
   * sûr, assez bas pour que *fabriquer* l'archive de test reste rapide : à
   * 300 Mo, c'est la compression du test lui-même qui dépassait le délai, pas
   * la lecture. Le rapport de compression reste celui d'une vraie bombe
   * (~24 Ko sur le disque pour 24 Mo dépliés) ; le comportement à 400 Mo a été
   * vérifié à la main — arrêt à 8 Mo en ~120 ms, tas stable sous 20 Mo.
   */
  const BOMB_BYTES = 24 * 1024 * 1024;

  /**
   * Une entrée très compressible : quelques dizaines de Ko sur le disque,
   * plusieurs dizaines de Mo une fois dépliés. C'est la forme exacte d'une
   * archive-bombe, et le seul test qui compte ici : le plafond doit être
   * appliqué pendant la décompression, pas d'après la taille annoncée par
   * l'archive — qui est choisie par la personne qui l'envoie.
   */
  async function bombFile(entryPath: string, fileName: string, mime = "") {
    const zip = new JSZip();
    zip.file(entryPath, "A".repeat(BOMB_BYTES));
    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    // L'archive elle-même doit rester sous la limite de taille de pièce
    // jointe, sinon c'est ce garde-fou-là qui répondrait, et le test ne
    // prouverait rien sur la décompression.
    expect(bytes.byteLength).toBeLessThan(20 * 1024 * 1024);
    return new File([toArrayBuffer(bytes)], fileName, { type: mime });
  }

  it("refuses an XLSX whose sharedStrings.xml is a decompression bomb", async () => {
    const file = await bombFile("xl/sharedStrings.xml", "bomb.xlsx");
    await expect(prepareAttachment(file)).rejects.toThrow("DECOMPRESSED_FILE_TOO_LARGE");
  });

  it("refuses a DOCX whose document.xml is a decompression bomb", async () => {
    const file = await bombFile("word/document.xml", "bomb.docx");
    await expect(prepareAttachment(file)).rejects.toThrow("DECOMPRESSED_FILE_TOO_LARGE");
  });

  it("skips a bomb entry in a plain ZIP but still summarises the rest", async () => {
    const zip = new JSZip();
    zip.file("huge.txt", "A".repeat(BOMB_BYTES));
    zip.file("src/index.js", "console.log('TokRouter');");
    const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    const result = await prepareAttachment(
      new File([toArrayBuffer(bytes)], "project.zip", { type: "application/zip" }),
    );
    expect(result.extractedText).toContain("console.log");
    expect(result.extractedText).not.toContain("AAAAAAAAAA");
  });

  it("still reads a legitimate spreadsheet through the capped reader", async () => {
    const zip = new JSZip();
    zip.file(
      "xl/sharedStrings.xml",
      "<sst><si><t>Chiffre d'affaires</t></si><si><t>Marge</t></si></sst>",
    );
    zip.file(
      "xl/worksheets/sheet1.xml",
      '<worksheet><sheetData><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row>' +
        "<row><c><v>1200</v></c><c><v>340</v></c></row></sheetData></worksheet>",
    );
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const result = await prepareAttachment(new File([toArrayBuffer(bytes)], "budget.xlsx"));
    expect(result.extractedText).toContain("Chiffre d'affaires");
    expect(result.extractedText).toContain("Marge");
    expect(result.extractedText).toContain("1200");
  });
});

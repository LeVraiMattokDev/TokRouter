import { describe, expect, it } from "vitest";
import {
  isImage,
  MAX_HISTORY_IMAGES,
  prepareAttachment,
  selectHistoryImageParts,
} from "./attachments";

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

describe("prepareAttachment — PDF handling", () => {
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

describe("prepareAttachment — images", () => {
  function imageFile(bytes: number, type = "image/png") {
    return new File([new Uint8Array(bytes)], "photo.png", { type });
  }

  it("keeps the image available for later turns by storing its data URL", async () => {
    const result = await prepareAttachment(imageFile(64), { modelSupportsImages: true });
    expect(result.imageParts).toHaveLength(1);
    expect(result.storedDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(result.storedDataUrl).toBe(result.imageParts![0].image_url.url);
  });

  it("still sends — but does not store — an image above the storage limit", async () => {
    const result = await prepareAttachment(imageFile(5 * 1024 * 1024), {
      modelSupportsImages: true,
    });
    expect(result.imageParts).toHaveLength(1);
    expect(result.storedDataUrl).toBeUndefined();
  });

  it("never stores a data URL for a non-image attachment", async () => {
    const result = await prepareAttachment(
      new File(["bonjour"], "notes.txt", { type: "text/plain" }),
    );
    expect(result.storedDataUrl).toBeUndefined();
  });
});

describe("selectHistoryImageParts", () => {
  const row = (messageId: string, dataUrl: string | null) => ({ messageId, dataUrl });

  it("groups stored images by message", () => {
    const parts = selectHistoryImageParts([
      row("m1", "data:image/png;base64,A"),
      row("m1", "data:image/png;base64,B"),
      row("m2", null),
      row("m3", "data:image/png;base64,C"),
    ]);
    expect(parts.get("m1")).toHaveLength(2);
    expect(parts.has("m2")).toBe(false);
    expect(parts.get("m3")![0].image_url.url).toBe("data:image/png;base64,C");
  });

  it("keeps only the most recent images when the conversation piles them up", () => {
    const rows = Array.from({ length: MAX_HISTORY_IMAGES + 4 }, (_, i) =>
      row(`m${i}`, `data:image/png;base64,${i}`),
    );
    const parts = selectHistoryImageParts(rows);
    const total = [...parts.values()].reduce((sum, group) => sum + group.length, 0);
    expect(total).toBe(MAX_HISTORY_IMAGES);
    // Ce sont bien les dernières images qui survivent, pas les premières.
    expect(parts.has("m0")).toBe(false);
    expect(parts.has(`m${MAX_HISTORY_IMAGES + 3}`)).toBe(true);
  });
});

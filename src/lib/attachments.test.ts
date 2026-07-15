import { describe, expect, it } from "vitest";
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

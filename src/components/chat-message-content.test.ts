import { describe, expect, it } from "vitest";
import { detectPreviewLanguage, normalizeHtmlArtifacts, previewDocument } from "./chat-message-content";

describe("HTML preview detection", () => {
  it("recognizes declared HTML aliases", () => {
    expect(detectPreviewLanguage("<p>Hello</p>", "html")).toBe("html");
    expect(detectPreviewLanguage("<p>Hello</p>", "markup")).toBe("html");
  });

  it("recognizes HTML when the model omits the fence language", () => {
    const source = "<!doctype html><html><head><title>Demo</title></head><body><main>Hello</main></body></html>";
    expect(detectPreviewLanguage(source, "text")).toBe("html");
  });

  it("wraps a raw HTML document in a fenced artifact", () => {
    const response = "Voici le site :\n<html><body><h1>Bonjour</h1></body></html>";
    const normalized = normalizeHtmlArtifacts(response);
    expect(normalized).toContain("```html");
    expect(normalized).toContain("<h1>Bonjour</h1>");
  });

  it("does not wrap an HTML document that is already fenced", () => {
    const response = "```html\n<html><body>Bonjour</body></html>\n```";
    expect(normalizeHtmlArtifacts(response)).toBe(response);
  });
});

describe("isolated HTML runtime", () => {
  it("provides temporary storage before the generated site's scripts run", () => {
    const source = "<html><head><script>localStorage.setItem('theme','dark')</script></head><body>Site</body></html>";
    const preview = previewDocument(source, "html");
    expect(preview).toContain('for(const name of ["localStorage","sessionStorage"])');
    expect(preview.indexOf("memoryStorage")).toBeLessThan(preview.indexOf("localStorage.setItem"));
  });
});

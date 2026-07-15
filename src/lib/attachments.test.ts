import { describe, expect, it } from "vitest";
import { isImage } from "./attachments";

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

import { describe, expect, it } from "vitest";
import { detectRequestedExportFormat, removeFalseFileLimitation } from "./file-intent";

describe("detectRequestedExportFormat", () => {
  it("detects a French PDF creation request", () => {
    expect(detectRequestedExportFormat("Crée-moi un fichier PDF sur ChatGPT Pro")).toBe("pdf");
  });

  it("detects Word and English requests", () => {
    expect(detectRequestedExportFormat("Fais-moi un document Word")).toBe("docx");
    expect(detectRequestedExportFormat("Generate a PDF report")).toBe("pdf");
  });

  it("does not mistake a tutorial question for a file request", () => {
    expect(detectRequestedExportFormat("Comment créer un PDF ?")).toBeNull();
    expect(detectRequestedExportFormat("How to make a PDF?")).toBeNull();
  });
});

describe("removeFalseFileLimitation", () => {
  it("removes a model disclaimer when TokRouter can create the file", () => {
    const content = "Je ne peux pas joindre directement un fichier PDF.\n\n# Guide\n\nContenu";
    expect(removeFalseFileLimitation(content)).toBe("# Guide\n\nContenu");
  });
});

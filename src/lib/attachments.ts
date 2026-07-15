import { PDFParse } from "pdf-parse";

export const MAX_ATTACHMENT_FILES = 8;
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 80_000;

export type ImagePromptPart = {
  type: "image_url";
  image_url: { url: string };
};

export type PreparedAttachment = {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  imagePart?: ImagePromptPart;
};

function isPdf(file: File) {
  return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
}

/** Vrai pour n'importe quel format d'image (PNG, JPEG, WEBP, GIF…), pas
 *  seulement PNG : le tri se fait sur le type MIME, jamais sur l'extension. */
export function isImage(file: File) {
  return file.type.startsWith("image/");
}

function isTextLike(file: File) {
  const name = file.name.toLowerCase();
  return (
    file.type.startsWith("text/") ||
    [
      ".md",
      ".markdown",
      ".csv",
      ".json",
      ".xml",
      ".yaml",
      ".yml",
      ".txt",
      ".log",
      ".ts",
      ".tsx",
      ".js",
      ".jsx",
      ".py",
      ".html",
      ".css",
    ].some((ext) => name.endsWith(ext))
  );
}

async function extractPdfText(file: File) {
  const buffer = Buffer.from(await file.arrayBuffer());
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text.replace(/\u0000/g, "").trim().slice(0, MAX_EXTRACTED_CHARS);
  } finally {
    await parser.destroy();
  }
}

async function fileToDataUrl(file: File) {
  const buffer = Buffer.from(await file.arrayBuffer());
  return `data:${file.type || "application/octet-stream"};base64,${buffer.toString("base64")}`;
}

export async function prepareAttachment(file: File): Promise<PreparedAttachment> {
  if (file.size > MAX_ATTACHMENT_BYTES) throw new Error("FILE_TOO_LARGE");

  const filename = file.name || "fichier";
  const mimeType = file.type || "application/octet-stream";
  const base = { filename, mimeType, sizeBytes: file.size };

  if (isPdf(file)) {
    return {
      ...base,
      extractedText:
        (await extractPdfText(file)) || "(Aucun texte extractible dans ce PDF.)",
    };
  }

  if (isTextLike(file)) {
    const text = (await file.text()).replace(/\u0000/g, "").trim();
    return {
      ...base,
      extractedText: text.slice(0, MAX_EXTRACTED_CHARS),
    };
  }

  if (isImage(file)) {
    return {
      ...base,
      extractedText: `(Image jointe: ${filename}, ${mimeType}, ${file.size} octets.)`,
      imagePart: { type: "image_url", image_url: { url: await fileToDataUrl(file) } },
    };
  }

  return {
    ...base,
    extractedText: `(Fichier joint non textuel: ${filename}, ${mimeType}, ${file.size} octets.)`,
  };
}

export function attachmentPromptBlock(
  attachments: { filename: string; extractedText: string }[],
) {
  if (attachments.length === 0) return "";
  return attachments
    .map((file) =>
      [
        `\n\n--- Fichier: ${file.filename} ---`,
        file.extractedText.trim() || "(Aucun texte extractible.)",
      ].join("\n"),
    )
    .join("");
}

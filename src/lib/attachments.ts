import JSZip, { type JSZipObject } from "jszip";
import { PDFParse } from "pdf-parse";

export const MAX_ATTACHMENT_FILES = 8;
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
export const MAX_TOTAL_ATTACHMENT_BYTES = 40 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 80_000;
const MAX_PDF_SCREENSHOT_PAGES = 5;
const MIN_USEFUL_PDF_TEXT_CHARS = 50;
const MAX_ARCHIVE_ENTRIES = 250;
const MAX_ARCHIVE_TEXT_FILES = 20;
const MAX_DECOMPRESSED_ENTRY_BYTES = 10 * 1024 * 1024;
const MAX_ARCHIVE_EXCERPT_BYTES = 1024 * 1024;
/**
 * Plafond décompressé cumulé pour un même fichier envoyé. Le plafond par
 * entrée ne suffit pas seul : 50 feuilles de tableur juste en dessous
 * reconstituent exactement la bombe qu'il est censé arrêter.
 */
const MAX_TOTAL_DECOMPRESSED_BYTES = 64 * 1024 * 1024;

export type ImagePromptPart = {
  type: "image_url";
  image_url: { url: string };
};

export type PreparedAttachment = {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  extractedText: string;
  imageParts?: ImagePromptPart[];
};

const TEXT_EXTENSIONS = new Set([
  ".txt", ".md", ".markdown", ".mdx", ".csv", ".tsv", ".json", ".jsonl",
  ".xml", ".yaml", ".yml", ".toml", ".ini", ".conf", ".config", ".env",
  ".log", ".sql", ".graphql", ".gql", ".html", ".htm", ".css", ".scss",
  ".sass", ".less", ".svg", ".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx",
  ".py", ".rb", ".php", ".java", ".kt", ".kts", ".swift", ".go", ".rs",
  ".c", ".h", ".cc", ".cpp", ".cxx", ".hpp", ".cs", ".fs", ".fsx", ".vb",
  ".sh", ".bash", ".zsh", ".fish", ".ps1", ".bat", ".cmd", ".dockerfile",
  ".vue", ".svelte", ".astro", ".tex", ".bib", ".rtf",
]);

const RASTER_IMAGE_TYPES = new Set([
  "image/png", "image/jpeg", "image/webp", "image/gif", "image/avif", "image/bmp",
]);

function extensionOf(name: string) {
  const index = name.lastIndexOf(".");
  return index >= 0 ? name.slice(index).toLowerCase() : "";
}

function isPdf(file: File) {
  return file.type === "application/pdf" || extensionOf(file.name) === ".pdf";
}

/** Formats d'image raster utilisables par les API vision courantes. Le SVG
 * est lu comme du code XML afin de ne pas exécuter de contenu actif. */
export function isImage(file: File) {
  return RASTER_IMAGE_TYPES.has(file.type.toLowerCase()) ||
    [".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".bmp"].includes(extensionOf(file.name));
}

function isTextLike(file: File) {
  return file.type.startsWith("text/") || TEXT_EXTENSIONS.has(extensionOf(file.name));
}

function stripNulls(text: string) {
  return text.split("\0").join("");
}

function decodeXmlEntities(text: string) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function xmlToText(xml: string) {
  return decodeXmlEntities(
    xml
      .replace(/<(?:w:tab|text:tab|a:tab)\b[^>]*\/?\s*>/gi, "\t")
      .replace(/<\/(?:w:p|text:p|a:p|a:tr|table:table-row)>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Taille décompressée **déclarée** par l'entrée, telle qu'inscrite dans le
 * catalogue de l'archive.
 *
 * C'est une valeur fournie par le fichier, donc par la personne qui l'envoie :
 * une archive peut parfaitement annoncer 1 Ko et en produire 4 Go. Elle ne
 * sert donc qu'à écarter gratuitement les cas honnêtes avant de lancer la
 * décompression — jamais de garantie. La garantie réelle est le plafond
 * appliqué pendant la lecture par `readZipEntry`.
 */
function declaredEntrySize(entry: JSZipObject) {
  return (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
}

/**
 * Lecture en flux d'une entrée. `internalStream` existe bien à l'exécution
 * (JSZip 3.10) mais n'est pas déclaré dans les typages publics du paquet —
 * seul `generateInternalStream`, son équivalent côté écriture, l'est. On
 * décrit donc ici la surface strictement utilisée, plutôt que de neutraliser
 * le typage de l'entrée entière.
 */
type ZipEntryStream = {
  on(event: "data", handler: (chunk: string) => void): ZipEntryStream;
  on(event: "error", handler: (error: Error) => void): ZipEntryStream;
  on(event: "end", handler: () => void): ZipEntryStream;
  resume(): ZipEntryStream;
  pause(): ZipEntryStream;
};

function entryStream(entry: JSZipObject): ZipEntryStream {
  return (entry as unknown as { internalStream(type: "string"): ZipEntryStream }).internalStream("string");
}

/** Un budget d'octets décompressés partagé par toutes les entrées d'un même fichier. */
type DecompressionBudget = { remaining: number };

function newBudget(total = MAX_TOTAL_DECOMPRESSED_BYTES): DecompressionBudget {
  return { remaining: total };
}

/**
 * Lit une entrée d'archive en s'arrêtant net au-delà du plafond.
 *
 * `entry.async("string")` décompresse l'entrée **entièrement en mémoire**
 * avant de rendre la main : sur une archive-bombe (un fichier de quelques
 * centaines de Ko qui se déplie en plusieurs Go de zéros), cela épuise le tas
 * du process Node et tue le worker — donc, en cluster PM2, un worker par
 * fichier envoyé. Contrôler la taille *déclarée* avant l'appel ne protège de
 * rien puisque cette taille est elle-même choisie par l'attaquant.
 *
 * On lit donc en flux et on compte les octets réellement produits : au
 * dépassement, le flux est mis en pause et n'est jamais relancé, ce qui
 * interrompt l'inflation à cet endroit. Mesuré sur une archive de 398 Ko
 * annonçant 400 Mo : arrêt à 8 Mo en ~120 ms, tas stable sous 20 Mo.
 *
 * Le budget est partagé entre les entrées d'un même document : sans lui, 50
 * feuilles juste sous le plafond individuel rétabliraient la même bombe.
 */
async function readZipEntry(
  entry: JSZipObject,
  budget: DecompressionBudget,
  cap = MAX_DECOMPRESSED_ENTRY_BYTES,
): Promise<string> {
  const limit = Math.min(cap, budget.remaining);
  if (declaredEntrySize(entry) > limit) throw new Error("DECOMPRESSED_FILE_TOO_LARGE");

  const text = await new Promise<string>((resolve, reject) => {
    const chunks: string[] = [];
    let total = 0;
    let settled = false;
    const stream = entryStream(entry);
    stream.on("data", (chunk: string) => {
      if (settled) return;
      total += chunk.length;
      if (total > limit) {
        settled = true;
        // Jamais relancé : l'inflation s'arrête ici plutôt que de remplir le tas.
        stream.pause();
        reject(new Error("DECOMPRESSED_FILE_TOO_LARGE"));
        return;
      }
      chunks.push(chunk);
    });
    stream.on("error", (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
    stream.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(chunks.join(""));
    });
    stream.resume();
  });

  budget.remaining -= text.length;
  return text;
}

async function readZipXml(zip: JSZip, path: string, budget: DecompressionBudget) {
  const entry = zip.file(path);
  if (!entry) return "";
  return xmlToText(await readZipEntry(entry, budget));
}

async function extractOfficeOrOpenDocument(file: File): Promise<string | null> {
  const extension = extensionOf(file.name);
  if (![".docx", ".pptx", ".xlsx", ".odt", ".ods", ".odp"].includes(extension)) return null;

  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const budget = newBudget();
  if (extension === ".docx") return readZipXml(zip, "word/document.xml", budget);
  if ([".odt", ".ods", ".odp"].includes(extension)) return readZipXml(zip, "content.xml", budget);

  if (extension === ".pptx") {
    const slides = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .slice(0, 100);
    // Séquentiel, pas `Promise.all` : le budget partagé doit être décompté au
    // fur et à mesure. En parallèle, 100 diapositives partiraient toutes avec
    // le budget intact et le plafond global ne s'appliquerait plus.
    const parts: string[] = [];
    for (const [index, name] of slides.entries()) {
      const text = await readZipXml(zip, name, budget);
      if (text) parts.push(`## Diapositive ${index + 1}\n${text}`);
    }
    return parts.join("\n\n");
  }

  const sharedStringsEntry = zip.file("xl/sharedStrings.xml");
  // Passe par le même plafond que les autres entrées : c'est précisément
  // l'entrée qui y échappait, et c'est la plus grosse d'un classeur réel.
  const sharedStringsXml = sharedStringsEntry ? await readZipEntry(sharedStringsEntry, budget) : "";
  const sharedStrings = Array.from(sharedStringsXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi))
    .map((match) => xmlToText(match[1]));
  const sheets = Object.keys(zip.files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .slice(0, 50);
  const sheetParts: string[] = [];
  for (const [index, name] of sheets.entries()) {
    const xml = await readZipEntry(zip.file(name)!, budget);
    const rows = Array.from(xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)).slice(0, 2_000);
    const textRows = rows.map((row) => Array.from(row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)).map((cell) => {
      const value = cell[2].match(/<v>([\s\S]*?)<\/v>/i)?.[1] ??
        cell[2].match(/<t[^>]*>([\s\S]*?)<\/t>/i)?.[1] ?? "";
      const decoded = decodeXmlEntities(value);
      return /\bt=["']s["']/.test(cell[1]) ? (sharedStrings[Number(decoded)] ?? decoded) : decoded;
    }).join("\t"));
    sheetParts.push(`## Feuille ${index + 1}\n${textRows.join("\n")}`);
  }
  return sheetParts.join("\n\n");
}

async function summarizeArchive(file: File) {
  const extension = extensionOf(file.name);
  if (extension !== ".zip" && file.type !== "application/zip") return null;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const budget = newBudget();
  const allNames = Object.keys(zip.files).filter((name) => !zip.files[name].dir);
  const names = allNames.slice(0, MAX_ARCHIVE_ENTRIES);
  const textCandidates = names.filter((name) => TEXT_EXTENSIONS.has(extensionOf(name))).slice(0, MAX_ARCHIVE_TEXT_FILES);
  const excerpts: string[] = [];
  for (const name of textCandidates) {
    // Une entrée trop grosse est sautée, pas fatale : le reste de l'archive
    // garde son intérêt. Seul le budget global, lui, arrête tout.
    let raw: string;
    try {
      raw = await readZipEntry(zip.files[name], budget, MAX_ARCHIVE_EXCERPT_BYTES);
    } catch {
      continue;
    }
    const text = stripNulls(raw).trim().slice(0, 8_000);
    if (text) excerpts.push(`### ${name}\n${text}`);
  }
  const truncated = allNames.length > names.length ? "\n(Liste tronquée.)" : "";
  return `Contenu de l'archive (${allNames.length} fichier(s)) :\n${names.join("\n")}${truncated}${
    excerpts.length ? `\n\nExtraits de fichiers texte :\n\n${excerpts.join("\n\n")}` : ""
  }`;
}

function rtfToText(source: string) {
  return source
    .replace(/\\par[d]?\b/g, "\n")
    .replace(/\\'[0-9a-f]{2}/gi, " ")
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractPdf(file: File, modelSupportsImages: boolean): Promise<{ text: string; imageParts?: ImagePromptPart[] }> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const text = stripNulls(result.text).trim().slice(0, MAX_EXTRACTED_CHARS);
    if (text.length >= MIN_USEFUL_PDF_TEXT_CHARS || !modelSupportsImages) return { text };
    try {
      const screenshot = await parser.getScreenshot({ desiredWidth: 1200, first: MAX_PDF_SCREENSHOT_PAGES });
      const imageParts: ImagePromptPart[] = screenshot.pages
        .filter((page): page is typeof page & { dataUrl: string } => !!page.dataUrl)
        .map((page) => ({ type: "image_url" as const, image_url: { url: page.dataUrl } }));
      return { text, imageParts: imageParts.length > 0 ? imageParts : undefined };
    } catch {
      return { text };
    }
  } finally {
    await parser.destroy();
  }
}

async function fileToDataUrl(file: File) {
  const buffer = Buffer.from(await file.arrayBuffer());
  return `data:${file.type || "application/octet-stream"};base64,${buffer.toString("base64")}`;
}

export async function prepareAttachment(file: File, opts: { modelSupportsImages: boolean } = { modelSupportsImages: false }): Promise<PreparedAttachment> {
  if (file.size > MAX_ATTACHMENT_BYTES) throw new Error("FILE_TOO_LARGE");

  const filename = file.name || "fichier";
  const mimeType = file.type || "application/octet-stream";
  const base = { filename, mimeType, sizeBytes: file.size };

  if (isPdf(file)) {
    const { text, imageParts } = await extractPdf(file, opts.modelSupportsImages);
    return {
      ...base,
      extractedText: text || (imageParts?.length
        ? `(PDF sans texte extractible : ${imageParts.length} page(s) transmise(s) en image.)`
        : "(Aucun texte extractible dans ce PDF.)"),
      imageParts,
    };
  }

  const officeText = await extractOfficeOrOpenDocument(file);
  if (officeText !== null) {
    return { ...base, extractedText: officeText.trim().slice(0, MAX_EXTRACTED_CHARS) || "(Document vide.)" };
  }

  const archiveText = await summarizeArchive(file);
  if (archiveText !== null) return { ...base, extractedText: archiveText.slice(0, MAX_EXTRACTED_CHARS) };

  if (isTextLike(file)) {
    const raw = stripNulls(await file.text());
    const text = extensionOf(filename) === ".rtf" ? rtfToText(raw) : raw.trim();
    return { ...base, extractedText: text.slice(0, MAX_EXTRACTED_CHARS) };
  }

  if (isImage(file)) {
    return {
      ...base,
      extractedText: `(Image jointe : ${filename}, ${mimeType}, ${file.size} octets.)`,
      imageParts: [{ type: "image_url", image_url: { url: await fileToDataUrl(file) } }],
    };
  }

  return {
    ...base,
    extractedText: `(Fichier binaire joint : ${filename}, ${mimeType}, ${file.size} octets. Son format n'est pas extractible automatiquement. Expliquez ce que vous souhaitez en faire ou fournissez une version PDF, Office, OpenDocument, texte ou ZIP.)`,
  };
}

export function attachmentPromptBlock(attachments: { filename: string; extractedText: string }[]) {
  if (attachments.length === 0) return "";
  return attachments
    .map((file) => [`\n\n--- Fichier : ${file.filename} ---`, file.extractedText.trim() || "(Aucun texte extractible.)"].join("\n"))
    .join("");
}

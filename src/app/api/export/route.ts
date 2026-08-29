import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import PDFDocument from "pdfkit";
import { getSession } from "@/lib/session";
import { openAiError } from "@/lib/openrouter";

export const runtime = "nodejs";

const FORMATS = new Set(["md", "txt", "html", "pdf", "docx"]);
const MAX_EXPORT_CHARS = 200_000;

function safeFilename(title: string) {
  return (title || "reponse-tokrouter")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "reponse-tokrouter";
}

function plainText(markdown: string) {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/```[a-z0-9_-]*\n?/gi, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1");
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]!);
}

function pdfBuffer(title: string, content: string) {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 56, info: { Title: title, Creator: "TokRouter" } });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.font("Helvetica-Bold").fontSize(20).fillColor("#111111").text(title);
    doc.moveDown(0.8);
    doc.font("Helvetica").fontSize(10.5).fillColor("#222222").text(plainText(content), {
      lineGap: 3,
      align: "left",
    });
    doc.end();
  });
}

function docxParagraphs(content: string) {
  return content.split("\n").map((line) => {
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length === 1 ? HeadingLevel.HEADING_1
        : heading[1].length === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3;
      return new Paragraph({ text: heading[2], heading: level });
    }
    const bullet = line.match(/^[-*+]\s+(.+)$/);
    if (bullet) return new Paragraph({ text: plainText(bullet[1]), bullet: { level: 0 } });
    return new Paragraph({ children: [new TextRun(plainText(line))], spacing: { after: line ? 100 : 40 } });
  });
}

export async function POST(req: Request) {
  if (!(await getSession())) return openAiError(401, "Non authentifié.", "unauthorized");

  let body: { content?: unknown; title?: unknown; format?: unknown };
  try {
    body = await req.json();
  } catch {
    return openAiError(400, "Requête invalide.", "invalid_request");
  }

  const content = typeof body.content === "string" ? body.content.slice(0, MAX_EXPORT_CHARS) : "";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "Réponse TokRouter";
  const format = typeof body.format === "string" ? body.format.toLowerCase() : "";
  if (!content || !FORMATS.has(format)) {
    return openAiError(400, "Contenu ou format d'export invalide.", "invalid_export");
  }

  let data: Buffer;
  let contentType: string;
  if (format === "pdf") {
    data = await pdfBuffer(title, content);
    contentType = "application/pdf";
  } else if (format === "docx") {
    const document = new Document({
      creator: "TokRouter",
      title,
      sections: [{ children: [new Paragraph({ text: title, heading: HeadingLevel.TITLE }), ...docxParagraphs(content)] }],
    });
    data = Buffer.from(await Packer.toBuffer(document));
    contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  } else if (format === "html") {
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:800px;margin:48px auto;padding:0 24px;color:#171717}pre{white-space:pre-wrap}</style></head><body><h1>${escapeHtml(title)}</h1><pre>${escapeHtml(content)}</pre></body></html>`;
    data = Buffer.from(html, "utf8");
    contentType = "text/html; charset=utf-8";
  } else {
    data = Buffer.from(format === "txt" ? plainText(content) : content, "utf8");
    contentType = format === "txt" ? "text/plain; charset=utf-8" : "text/markdown; charset=utf-8";
  }

  const filename = `${safeFilename(title)}.${format}`;
  const responseBody = new Uint8Array(data.length);
  responseBody.set(data);
  return new Response(responseBody, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

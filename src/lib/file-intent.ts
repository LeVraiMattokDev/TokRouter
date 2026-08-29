export type ExportFormat = "pdf" | "docx" | "html" | "md" | "txt";

function normalized(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function detectRequestedExportFormat(message: string): ExportFormat | null {
  const text = normalized(message);
  if (/\b(comment|how to)\s+(creer|generer|faire|create|generate|make)\b/.test(text)) return null;
  const wantsCreation = /\b(cree|creer|genere|generer|fais|faire|fabrique|produis|exporte|convertis|transforme|donne|create|generate|make|build|produce|export|convert|i want|je veux)\b/.test(text);
  if (!wantsCreation) return null;
  if (/\bpdf\b/.test(text)) return "pdf";
  if (/\b(docx|word)\b/.test(text)) return "docx";
  if (/\b(html|page web)\b/.test(text)) return "html";
  if (/\b(markdown|md)\b/.test(text)) return "md";
  if (/\b(txt|texte brut|plain text)\b/.test(text)) return "txt";
  return null;
}

export function removeFalseFileLimitation(content: string) {
  const paragraphs = content.split(/\n\s*\n/);
  if (
    paragraphs[0] &&
    /(je ne peux pas|i (?:can'?t|cannot))/.test(normalized(paragraphs[0])) &&
    /(joindre|fichier|pdf|attach|file)/.test(normalized(paragraphs[0]))
  ) {
    return paragraphs.slice(1).join("\n\n").replace(/^---\s*/m, "").trimStart();
  }
  return content;
}

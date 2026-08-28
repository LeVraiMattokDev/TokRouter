/**
 * Générateur de PDF minimal, sans dépendance.
 *
 * Le projet lit déjà des PDF (`pdf-parse`), mais aucune brique n'en produit.
 * Plutôt que d'ajouter une bibliothèque de rendu complète pour un besoin
 * volontairement étroit — transformer en document lisible le Markdown produit
 * par un modèle (voir lib/generated-files.ts) — on écrit ici un PDF 1.4 à la
 * main : polices standard (Helvetica, Helvetica-Bold, Courier), pagination,
 * césure des lignes à la largeur réelle des glyphes.
 *
 * Ce qui est volontairement hors périmètre : images, tableaux dessinés,
 * couleurs, gras/italique en milieu de ligne (les marqueurs Markdown inline
 * sont retirés, pas stylés). Un tableau Markdown est rendu en chasse fixe,
 * ce qui préserve l'alignement des colonnes sans moteur de mise en page.
 */

// Largeurs officielles des glyphes ASCII (unités de 1/1000 em) des polices
// PostScript standard, indexées à partir de l'espace (0x20). Sans elles, la
// césure se ferait « au jugé » et les lignes déborderaient de la marge.
const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const HELVETICA_BOLD_WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

const COURIER_WIDTH = 600;

export type PdfFont = "regular" | "bold" | "mono";

const FONT_RESOURCE: Record<PdfFont, string> = {
  regular: "F1",
  bold: "F2",
  mono: "F3",
};

// Caractères courants hors Latin-1 que le modèle produit régulièrement
// (apostrophes typographiques, tirets longs, puces…) et leur code WinAnsi.
const WINANSI_EXTRAS: Record<string, number> = {
  "€": 0x80,
  "‚": 0x82,
  "ƒ": 0x83,
  "„": 0x84,
  "…": 0x85,
  "†": 0x86,
  "‡": 0x87,
  "ˆ": 0x88,
  "‰": 0x89,
  "Š": 0x8a,
  "‹": 0x8b,
  "Œ": 0x8c,
  "Ž": 0x8e,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "˜": 0x98,
  "™": 0x99,
  "š": 0x9a,
  "›": 0x9b,
  "œ": 0x9c,
  "ž": 0x9e,
  "Ÿ": 0x9f,
};

/** Retire les diacritiques : sert uniquement à estimer la largeur d'un
 *  caractère accentué (é ≈ e), jamais à modifier le texte rendu. */
function deaccent(char: string) {
  return char.normalize("NFD").replace(/[\u0300-\u036f]/g, "") || char;
}

export function glyphWidth(char: string, font: PdfFont, size: number) {
  if (font === "mono") return (COURIER_WIDTH / 1000) * size;
  const table = font === "bold" ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  const code = deaccent(char).charCodeAt(0);
  const width =
    code >= 0x20 && code - 0x20 < table.length
      ? table[code - 0x20]
      : // Caractère hors table (puce, tiret long, symbole…) : largeur
        // moyenne plutôt qu'une césure fausse.
        table["m".charCodeAt(0) - 0x20];
  return (width / 1000) * size;
}

export function textWidth(text: string, font: PdfFont, size: number) {
  let total = 0;
  for (const char of text) total += glyphWidth(char, font, size);
  return total;
}

/** Découpe un texte en lignes tenant dans `maxWidth`. Un mot plus long que la
 *  ligne (URL, jeton sans espace) est coupé au caractère plutôt que de
 *  déborder. */
export function wrapText(
  text: string,
  font: PdfFont,
  size: number,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let current = "";

  const pushCurrent = () => {
    if (current) lines.push(current);
    current = "";
  };

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word;
    if (textWidth(candidate, font, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    pushCurrent();
    if (textWidth(word, font, size) <= maxWidth) {
      current = word;
      continue;
    }
    let chunk = "";
    for (const char of word) {
      if (textWidth(chunk + char, font, size) > maxWidth && chunk) {
        lines.push(chunk);
        chunk = char;
      } else {
        chunk += char;
      }
    }
    current = chunk;
  }
  pushCurrent();
  return lines.length > 0 ? lines : [""];
}

/** Encode une chaîne en littéral PDF (WinAnsi) : parenthèses et antislash
 *  échappés, tout octet non ASCII écrit en octal pour garder un fichier
 *  purement ASCII. */
export function pdfString(text: string) {
  let out = "";
  for (const char of text) {
    if (char === "(" || char === ")" || char === "\\") {
      out += `\\${char}`;
      continue;
    }
    const code = WINANSI_EXTRAS[char] ?? char.codePointAt(0)!;
    if (code >= 0x20 && code <= 0x7e) {
      out += char;
    } else if (code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, "0")}`;
    } else {
      // Hors WinAnsi (emoji, alphabets non latins) : on translittère plutôt
      // que d'écrire un octet faux, qui afficherait un glyphe aléatoire.
      const fallback = deaccent(char);
      out += fallback.codePointAt(0)! <= 0x7e ? fallback : "?";
    }
  }
  return out;
}

// --- Découpage du Markdown en blocs -----------------------------------------

type Block = {
  text: string;
  font: PdfFont;
  size: number;
  indent: number;
  spaceBefore: number;
  spaceAfter: number;
  /** Ligne horizontale (`---`) plutôt qu'un texte. */
  rule?: boolean;
  /** Bloc de code / tableau : pas de césure « mots », rendu tel quel. */
  preformatted?: boolean;
};

/** Retire les marqueurs Markdown inline que le rendu ne sait pas styler, en
 *  gardant le texte lisible (`**gras**` → `gras`, `[lien](url)` → `lien (url)`). */
export function stripInlineMarkdown(line: string) {
  return line
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_]([\s).,;:!?]|$)/g, "$1$2$3")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/~~(.+?)~~/g, "$1");
}

const BODY_SIZE = 11;
const LINE_RATIO = 1.35;

function markdownToBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  let inCodeFence = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\t/g, "    ");
    const trimmed = line.trim();

    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) {
      blocks.push({
        text: line,
        font: "mono",
        size: 9.5,
        indent: 10,
        spaceBefore: 0,
        spaceAfter: 0,
        preformatted: true,
      });
      continue;
    }

    if (!trimmed) {
      blocks.push({ text: "", font: "regular", size: BODY_SIZE, indent: 0, spaceBefore: 0, spaceAfter: 5 });
      continue;
    }

    if (/^(-{3,}|_{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ text: "", font: "regular", size: BODY_SIZE, indent: 0, spaceBefore: 6, spaceAfter: 8, rule: true });
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const size = level === 1 ? 20 : level === 2 ? 15 : 12.5;
      blocks.push({
        text: stripInlineMarkdown(heading[2]),
        font: "bold",
        size,
        indent: 0,
        spaceBefore: level === 1 ? 4 : 12,
        spaceAfter: 6,
      });
      continue;
    }

    // Un tableau Markdown reste aligné en chasse fixe ; la ligne de
    // séparation (|---|---|) n'apporte rien une fois rendue et est retirée.
    if (trimmed.startsWith("|")) {
      if (/^\|[\s:|-]+\|?$/.test(trimmed)) continue;
      blocks.push({
        text: trimmed,
        font: "mono",
        size: 9,
        indent: 4,
        spaceBefore: 0,
        spaceAfter: 1,
        preformatted: true,
      });
      continue;
    }

    const bullet = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      blocks.push({
        text: `• ${stripInlineMarkdown(bullet[1])}`,
        font: "regular",
        size: BODY_SIZE,
        indent: 14,
        spaceBefore: 0,
        spaceAfter: 3,
      });
      continue;
    }

    const numbered = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
    if (numbered) {
      blocks.push({
        text: `${numbered[1]}. ${stripInlineMarkdown(numbered[2])}`,
        font: "regular",
        size: BODY_SIZE,
        indent: 14,
        spaceBefore: 0,
        spaceAfter: 3,
      });
      continue;
    }

    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      blocks.push({
        text: stripInlineMarkdown(quote[1]),
        font: "regular",
        size: BODY_SIZE,
        indent: 20,
        spaceBefore: 0,
        spaceAfter: 4,
      });
      continue;
    }

    blocks.push({
      text: stripInlineMarkdown(trimmed),
      font: "regular",
      size: BODY_SIZE,
      indent: 0,
      spaceBefore: 0,
      spaceAfter: 5,
    });
  }

  return blocks;
}

// --- Assemblage du PDF -------------------------------------------------------

const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 56;

type PageOp = string;

function layoutPages(blocks: Block[]): PageOp[][] {
  const pages: PageOp[][] = [];
  let ops: PageOp[] = [];
  let y = PAGE_HEIGHT - MARGIN;
  const contentWidth = PAGE_WIDTH - MARGIN * 2;
  const bottom = MARGIN;

  const newPage = () => {
    pages.push(ops);
    ops = [];
    y = PAGE_HEIGHT - MARGIN;
  };

  for (const block of blocks) {
    y -= block.spaceBefore;

    if (block.rule) {
      if (y - 2 < bottom) newPage();
      ops.push(
        `0.6 w 0.6 0.6 0.6 RG ${MARGIN} ${y.toFixed(2)} m ${(PAGE_WIDTH - MARGIN).toFixed(2)} ${y.toFixed(2)} l S 0 0 0 RG`,
      );
      y -= block.spaceAfter;
      continue;
    }

    if (!block.text) {
      y -= block.spaceAfter;
      continue;
    }

    const available = contentWidth - block.indent;
    const lines = block.preformatted
      ? // Une ligne préformatée trop large est tronquée : la couper en deux
        // casserait l'alignement, seule raison d'être de ce mode.
        [truncateToWidth(block.text, block.font, block.size, available)]
      : wrapText(block.text, block.font, block.size, available);
    const lineHeight = block.size * LINE_RATIO;

    for (const line of lines) {
      if (y - lineHeight < bottom) newPage();
      y -= lineHeight;
      ops.push(
        `BT /${FONT_RESOURCE[block.font]} ${block.size} Tf ${(MARGIN + block.indent).toFixed(2)} ${y.toFixed(2)} Td (${pdfString(line)}) Tj ET`,
      );
    }
    y -= block.spaceAfter;
  }

  pages.push(ops);
  return pages;
}

function truncateToWidth(text: string, font: PdfFont, size: number, maxWidth: number) {
  if (textWidth(text, font, size) <= maxWidth) return text;
  let out = "";
  for (const char of text) {
    if (textWidth(`${out}${char}…`, font, size) > maxWidth) break;
    out += char;
  }
  return `${out}…`;
}

/**
 * Rend un texte Markdown en PDF. Retourne les octets du fichier, prêts à être
 * renvoyés en téléchargement.
 */
export function renderMarkdownToPdf(source: string, opts: { title?: string } = {}): Uint8Array {
  const blocks = markdownToBlocks(source);
  const pages = layoutPages(blocks);

  const objects: string[] = [];
  const addObject = (body: string) => {
    objects.push(body);
    return objects.length; // numéro d'objet (1-indexé)
  };

  // Les polices et le catalogue de pages sont référencés avant d'être écrits :
  // on réserve leurs numéros en les créant d'abord.
  const fontRegular = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBold = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const fontMono = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>");
  const resources = `<< /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R /F3 ${fontMono} 0 R >> >>`;

  const pagesObjectNumber = objects.length + 1;
  addObject("<< >>"); // remplacé plus bas, une fois les pages numérotées

  const pageNumbers: number[] = [];
  for (const ops of pages) {
    const stream = ops.join("\n");
    const contentNumber = addObject(
      `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    );
    pageNumbers.push(
      addObject(
        `<< /Type /Page /Parent ${pagesObjectNumber} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources ${resources} /Contents ${contentNumber} 0 R >>`,
      ),
    );
  }

  objects[pagesObjectNumber - 1] =
    `<< /Type /Pages /Count ${pageNumbers.length} /Kids [${pageNumbers.map((n) => `${n} 0 R`).join(" ")}] >>`;

  const infoNumber = addObject(
    `<< /Producer (TokRouter) /Creator (TokRouter)${opts.title ? ` /Title (${pdfString(opts.title)})` : ""} >>`,
  );
  const catalogNumber = addObject(`<< /Type /Catalog /Pages ${pagesObjectNumber} 0 R >>`);

  let file = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(file, "latin1"));
    file += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(file, "latin1");
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    file += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  file += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogNumber} 0 R /Info ${infoNumber} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(file, "latin1"));
}

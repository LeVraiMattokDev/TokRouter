/**
 * Fichiers produits par le modèle (« génère-moi un PDF »).
 *
 * Le modèle n'écrit pas d'octets : il émet un bloc balisé dans sa réponse,
 *
 *     ```tokfile:rapport.pdf
 *     # Rapport
 *     …
 *     ```
 *
 * que l'interface affiche comme une carte de téléchargement. Le fichier est
 * ensuite rendu à la demande (voir /api/files/render et lib/file-render.ts) à
 * partir du texte du message : rien de binaire n'est stocké, le téléchargement
 * reflète toujours le message affiché, et une conversation relue des mois plus
 * tard redonne exactement le même fichier. Les images, elles, ne sont pas
 * reconstructibles et sont stockées en base (voir schema.generatedImages).
 *
 * Ce module est volontairement isomorphe (aucune dépendance Node) : le chat
 * l'utilise côté navigateur pour découper la réponse en cours de streaming.
 */

export const MAX_GENERATED_FILE_CHARS = 200_000;

export type GeneratedFileFormat = {
  mimeType: string;
  /** Le contenu du bloc est-il transformé (PDF) ou écrit tel quel ? */
  rendered: boolean;
};

// Formats autorisés en sortie. Volontairement restreint à des formats
// documentaires : on ne laisse pas un modèle fabriquer un exécutable, une
// archive ou un script que l'utilisateur téléchargerait depuis notre domaine.
export const GENERATED_FILE_FORMATS: Record<string, GeneratedFileFormat> = {
  pdf: { mimeType: "application/pdf", rendered: true },
  md: { mimeType: "text/markdown; charset=utf-8", rendered: false },
  txt: { mimeType: "text/plain; charset=utf-8", rendered: false },
  csv: { mimeType: "text/csv; charset=utf-8", rendered: false },
  json: { mimeType: "application/json; charset=utf-8", rendered: false },
  html: { mimeType: "text/html; charset=utf-8", rendered: false },
  xml: { mimeType: "application/xml; charset=utf-8", rendered: false },
  yaml: { mimeType: "application/yaml; charset=utf-8", rendered: false },
};

export type GeneratedFileBlock = {
  filename: string;
  extension: string;
  content: string;
};

/** Segment d'une réponse : du texte normal, ou un fichier à télécharger.
 *  `complete` distingue un bloc encore en cours de streaming (pas de
 *  téléchargement proposé tant que le fichier n'est pas terminé). */
export type MessageSegment =
  | { type: "text"; text: string }
  | ({ type: "file"; complete: boolean } & GeneratedFileBlock);

const FENCE_OPEN = /^[ \t]*```tokfile:(.+?)[ \t]*$/;
const FENCE_CLOSE = /^[ \t]*```[ \t]*$/;

/** Nom de fichier sûr : pas de chemin, pas de caractère de contrôle, une
 *  extension connue. Retourne null si l'extension n'est pas prise en charge —
 *  le bloc reste alors affiché comme un simple bloc de code. */
export function normalizeGeneratedFilename(
  raw: string,
): { filename: string; extension: string } | null {
  const base = raw
    .trim()
    .replace(/^["']|["']$/g, "")
    // Un nom venant du modèle ne doit jamais pouvoir désigner un chemin.
    .split(/[\\/]/)
    .pop()!
    .replace(/[\u0000-\u001f<>:"|?*]/g, "")
    .trim();
  if (!base || base.startsWith(".")) return null;

  const dot = base.lastIndexOf(".");
  if (dot <= 0) return null;
  const extension = base.slice(dot + 1).toLowerCase();
  if (!GENERATED_FILE_FORMATS[extension]) return null;

  const stem = base.slice(0, dot).slice(0, 80).trim();
  if (!stem) return null;
  return { filename: `${stem}.${extension}`, extension };
}

/**
 * Découpe une réponse de modèle en segments texte / fichier. Un bloc dont
 * l'extension n'est pas prise en charge reste du texte : il s'affiche comme
 * n'importe quel bloc de code plutôt que de disparaître.
 */
export function splitGeneratedFileSegments(text: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  const lines = text.split("\n");
  let buffer: string[] = [];

  const flushText = () => {
    if (buffer.length === 0) return;
    const joined = buffer.join("\n");
    if (joined.trim()) segments.push({ type: "text", text: joined });
    buffer = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const opening = lines[i].match(FENCE_OPEN);
    const normalized = opening ? normalizeGeneratedFilename(opening[1]) : null;
    if (!opening || !normalized) {
      buffer.push(lines[i]);
      continue;
    }

    const body: string[] = [];
    let complete = false;
    let cursor = i + 1;
    for (; cursor < lines.length; cursor += 1) {
      if (FENCE_CLOSE.test(lines[cursor])) {
        complete = true;
        break;
      }
      body.push(lines[cursor]);
    }

    flushText();
    segments.push({
      type: "file",
      complete,
      filename: normalized.filename,
      extension: normalized.extension,
      content: body.join("\n").slice(0, MAX_GENERATED_FILE_CHARS),
    });
    i = cursor;
  }

  flushText();
  return segments;
}

/** Blocs de fichiers complets d'une réponse (les blocs encore en cours de
 *  streaming sont ignorés). */
export function parseGeneratedFileBlocks(text: string): GeneratedFileBlock[] {
  return splitGeneratedFileSegments(text).flatMap((segment) =>
    segment.type === "file" && segment.complete
      ? [{ filename: segment.filename, extension: segment.extension, content: segment.content }]
      : [],
  );
}

/**
 * Directive ajoutée en message système du chat web. Sans elle, un modèle prié
 * de « générer un PDF » répond du texte ou promet un fichier qu'il ne peut pas
 * produire ; avec elle, il émet un bloc que l'interface transforme en
 * téléchargement réel.
 */
export const FILE_OUTPUT_SYSTEM_PROMPT = [
  "Tu peux produire des fichiers téléchargeables.",
  `Quand l'utilisateur demande un fichier (${Object.keys(GENERATED_FILE_FORMATS).join(", ")}), réponds avec un bloc de code`,
  "dont le langage est `tokfile:<nom-du-fichier.extension>`, par exemple :",
  "",
  "```tokfile:rapport.pdf",
  "# Titre du rapport",
  "",
  "Le contenu complet du document, en Markdown.",
  "```",
  "",
  "Règles : un bloc par fichier ; le bloc contient le fichier entier, sans commentaire ni extrait ;",
  "pour un PDF, écris du Markdown (titres, listes, tableaux), la mise en page est automatique ;",
  "pour csv/json/xml/yaml/html, écris directement le format demandé ;",
  "n'annonce pas de lien de téléchargement, l'interface l'ajoute.",
  "N'utilise ce bloc que si un fichier est explicitement souhaité ; sinon réponds normalement.",
].join("\n");

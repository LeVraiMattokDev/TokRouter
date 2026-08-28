import { NextRequest } from "next/server";
import { renderGeneratedFile } from "@/lib/file-render";
import {
  MAX_GENERATED_FILE_CHARS,
  normalizeGeneratedFilename,
} from "@/lib/generated-files";
import { getSession } from "@/lib/session";
import { openAiError } from "@/lib/openrouter";

export const runtime = "nodejs";

/** Encodage RFC 5987 : garde un nom lisible pour les clients récents tout en
 *  offrant un repli ASCII aux plus anciens. */
function contentDisposition(filename: string) {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/**
 * Rend un fichier demandé par l'utilisateur à partir du bloc `tokfile` produit
 * par le modèle (voir lib/generated-files.ts). Le contenu vient du client :
 * c'est le texte du message qu'il a déjà sous les yeux, et le fichier ne
 * repart que vers lui — jamais de stockage, jamais de partage.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return openAiError(401, "Non authentifié.", "unauthorized");

  let body: { filename?: unknown; content?: unknown };
  try {
    body = await req.json();
  } catch {
    return openAiError(400, "Requête invalide.", "invalid_request");
  }

  if (typeof body.filename !== "string" || typeof body.content !== "string") {
    return openAiError(400, "filename et content sont requis.", "invalid_request");
  }
  if (body.content.length > MAX_GENERATED_FILE_CHARS) {
    return openAiError(413, "Contenu trop volumineux.", "content_too_large");
  }

  const normalized = normalizeGeneratedFilename(body.filename);
  if (!normalized) {
    return openAiError(400, "Format de fichier non pris en charge.", "unsupported_format");
  }

  let rendered: { bytes: Uint8Array; mimeType: string };
  try {
    rendered = renderGeneratedFile({ ...normalized, content: body.content });
  } catch {
    return openAiError(500, "Impossible de générer ce fichier.", "render_failed");
  }

  return new Response(rendered.bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": rendered.mimeType,
      "Content-Length": String(rendered.bytes.byteLength),
      // Toujours en pièce jointe, jamais rendu dans l'onglet : un fichier HTML
      // produit par un modèle ne doit pas s'exécuter sur notre origine.
      "Content-Disposition": contentDisposition(normalized.filename),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

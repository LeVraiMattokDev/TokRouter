import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  generatedImages,
  messageAttachments,
  messages,
} from "@/db/schema";
import { getSession } from "@/lib/session";

export const runtime = "nodejs";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// On ne se fie jamais au type MIME stocké pour composer l'en-tête : seules
// ces valeurs, toutes inoffensives à afficher, sont servies telles quelles.
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

/** Data URL (`data:image/png;base64,…`) → couple type MIME / octets. */
function decodeImageDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), data: match[2] };
}

/**
 * Sert une image d'une conversation : soit une image produite par un modèle
 * (`images`), soit une image envoyée par l'utilisateur (`attachments`). Dans
 * les deux cas l'accès est restreint au propriétaire de la conversation :
 * connaître l'identifiant ne suffit jamais.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ kind: string; id: string }> },
) {
  const session = await getSession();
  if (!session) return new Response("Non authentifié.", { status: 401 });

  const { kind, id } = await params;
  if (!UUID_PATTERN.test(id)) return new Response("Introuvable.", { status: 404 });
  if (kind !== "images" && kind !== "attachments") {
    return new Response("Introuvable.", { status: 404 });
  }

  let image: { mimeType: string; data: string } | null = null;

  if (kind === "images") {
    const [row] = await db
      .select({ mimeType: generatedImages.mimeType, data: generatedImages.data })
      .from(generatedImages)
      .innerJoin(messages, eq(generatedImages.messageId, messages.id))
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(and(eq(generatedImages.id, id), eq(conversations.userId, session.user.id)))
      .limit(1);
    image = row ?? null;
  } else {
    const [row] = await db
      .select({ dataUrl: messageAttachments.dataUrl })
      .from(messageAttachments)
      .innerJoin(messages, eq(messageAttachments.messageId, messages.id))
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(and(eq(messageAttachments.id, id), eq(conversations.userId, session.user.id)))
      .limit(1);
    image = row?.dataUrl ? decodeImageDataUrl(row.dataUrl) : null;
  }

  if (!image) return new Response("Introuvable.", { status: 404 });

  const bytes = Buffer.from(image.data, "base64");
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": ALLOWED_MIME.has(image.mimeType) ? image.mimeType : "image/png",
      "Content-Length": String(bytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      // Contenu privé : jamais mis en cache par un intermédiaire partagé.
      "Cache-Control": "private, max-age=86400",
    },
  });
}

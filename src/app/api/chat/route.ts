import { NextRequest } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  generatedImages,
  messageAttachments,
  messages,
} from "@/db/schema";
import {
  attachmentPromptBlock,
  isImage,
  MAX_ATTACHMENT_FILES,
  prepareAttachment,
  selectHistoryImageParts,
  type ImagePromptPart,
} from "@/lib/attachments";
import { FILE_OUTPUT_SYSTEM_PROMPT } from "@/lib/generated-files";
import { getSession } from "@/lib/session";
import {
  checkModelAndBalance,
  forwardChatCompletion,
  getModelCapabilities,
  openAiError,
  type GeneratedImage,
} from "@/lib/openrouter";

export const maxDuration = 300;
export const runtime = "nodejs";

// Une réponse ne conserve qu'un nombre borné d'images, et aucune au-delà de
// cette taille : le stockage vit en base (voir schema.generatedImages), il ne
// doit pas pouvoir grossir sans limite au rythme d'un modèle bavard.
const MAX_STORED_GENERATED_IMAGES = 4;
const MAX_GENERATED_IMAGE_BYTES = 8 * 1024 * 1024;
// Images générées au tour précédent renvoyées au modèle pour permettre une
// retouche. Chaque image renvoyée est facturée à l'utilisateur : on en garde
// le strict nécessaire.
const MAX_REPLAYED_GENERATED_IMAGES = 2;

type ParsedChatBody = {
  conversationId?: string;
  model?: string;
  content: string;
  files: File[];
};

async function parseChatBody(req: NextRequest): Promise<ParsedChatBody> {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    return {
      conversationId: String(form.get("conversationId") ?? "") || undefined,
      model: String(form.get("model") ?? "") || undefined,
      content: String(form.get("content") ?? ""),
      files: form
        .getAll("files")
        .filter((value): value is File => value instanceof File)
        .slice(0, MAX_ATTACHMENT_FILES),
    };
  }

  const body = (await req.json()) as {
    conversationId?: string;
    model?: string;
    content?: string;
  };
  return {
    conversationId: body.conversationId,
    model: body.model,
    content: body.content ?? "",
    files: [],
  };
}

function promptMessageContent(
  content: string,
  attachments: { filename: string; extractedText: string }[],
) {
  const base = content.trim() || "Analyse les fichiers joints.";
  return `${base}${attachmentPromptBlock(attachments)}`;
}

/** Découpe une data URL en couple (type MIME, base64), ou null si elle n'est
 *  pas exploitable — on ne stocke jamais une valeur qu'on ne saurait resservir. */
function parseImageDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const data = match[2].replace(/\s+/g, "");
  const sizeBytes = Math.floor((data.length * 3) / 4);
  if (sizeBytes === 0 || sizeBytes > MAX_GENERATED_IMAGE_BYTES) return null;
  return { mimeType: match[1].toLowerCase(), data, sizeBytes };
}

async function storeGeneratedImages(messageId: string, images: GeneratedImage[]) {
  const rows = images
    .slice(0, MAX_STORED_GENERATED_IMAGES)
    .map((image) => parseImageDataUrl(image.dataUrl))
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .map((row) => ({ messageId, ...row }));
  if (rows.length > 0) await db.insert(generatedImages).values(rows);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return openAiError(401, "Non authentifié.", "unauthorized");
  const userId = session.user.id;

  let body: ParsedChatBody;
  try {
    body = await parseChatBody(req);
  } catch {
    return openAiError(400, "Requête invalide.", "invalid_request");
  }
  const { conversationId, model, content, files } = body;

  const { checkFreeTierLimits } = await import("@/lib/limits");
  const limitError = await checkFreeTierLimits(userId, content, "web");
  if (limitError) return limitError;
  if (!model || (!content.trim() && files.length === 0)) {
    return openAiError(
      400,
      "model et content ou fichiers sont requis.",
      "invalid_request",
    );
  }

  const accessError = await checkModelAndBalance(model, userId);
  if (accessError) return accessError;

  // La capacité vision du modèle sert à trois choses : rejeter une image
  // envoyée à un modèle qui ne la supporte pas, décider si un PDF sans texte
  // extractible (scan) doit être rendu en images plutôt qu'ignoré, et
  // réinjecter les images de l'historique.
  const { supportsImages: modelSupportsImages } = await getModelCapabilities(model);

  // Défense en profondeur : les PDF et fichiers texte sont convertis en
  // texte et acceptés par n'importe quel modèle. Seules les images
  // requièrent un modèle vision — déjà filtré côté client (voir
  // chat-shell.tsx), revérifié ici au cas où l'état du client serait périmé.
  if (!modelSupportsImages && files.some(isImage)) {
    return openAiError(
      400,
      "Ce modèle ne prend pas en charge les images. Choisissez un modèle compatible ou joignez un autre type de fichier.",
      "images_not_supported",
    );
  }

  // Charge ou crée la conversation
  let convId = conversationId ?? null;
  if (convId) {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, convId), eq(conversations.userId, userId)))
      .limit(1);
    if (!conv) return openAiError(404, "Conversation introuvable.", "not_found");
  } else {
    const title =
      content.trim().slice(0, 60) ||
      files[0]?.name?.slice(0, 60) ||
      "Nouvelle conversation";
    const [conv] = await db
      .insert(conversations)
      .values({ userId, title, model })
      .returning();
    convId = conv.id;
  }

  const extractedAttachments = [];
  try {
    for (const file of files) {
      extractedAttachments.push(await prepareAttachment(file, { modelSupportsImages }));
    }
  } catch (err) {
    const code = (err as Error).message;
    return openAiError(
      400,
      code === "FILE_TOO_LARGE"
        ? "Fichier trop volumineux."
        : "Impossible de lire ce fichier.",
      "invalid_file",
    );
  }

  const displayContent =
    content.trim() ||
    `Fichier${extractedAttachments.length > 1 ? "s" : ""} joint${extractedAttachments.length > 1 ? "s" : ""}: ${extractedAttachments
      .map((f) => f.filename)
      .join(", ")}`;

  const [userMessage] = await db.insert(messages).values({
    conversationId: convId,
    role: "user",
    content: displayContent,
    model,
  }).returning();

  if (extractedAttachments.length > 0) {
    await db.insert(messageAttachments).values(
      extractedAttachments.map((file) => ({
        messageId: userMessage.id,
        filename: file.filename,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        extractedText: file.extractedText,
        dataUrl: file.storedDataUrl ?? null,
      })),
    );
  }

  // Historique (40 derniers messages)
  const history = await db
    .select({ id: messages.id, role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, convId))
    .orderBy(asc(messages.createdAt));
  const recent = history.slice(-40);
  const recentIds = recent.map((m) => m.id);
  const attachments =
    recentIds.length > 0
      ? await db
          .select({
            messageId: messageAttachments.messageId,
            filename: messageAttachments.filename,
            extractedText: messageAttachments.extractedText,
            dataUrl: messageAttachments.dataUrl,
          })
          .from(messageAttachments)
          .where(inArray(messageAttachments.messageId, recentIds))
          .orderBy(asc(messageAttachments.createdAt))
      : [];
  const attachmentsByMessage = new Map<string, typeof attachments>();
  for (const attachment of attachments) {
    const group = attachmentsByMessage.get(attachment.messageId) ?? [];
    group.push(attachment);
    attachmentsByMessage.set(attachment.messageId, group);
  }
  // Les images conservées en base sont réinjectées dans l'historique : sans
  // cela, une conversation vision « oubliait » l'image dès le tour suivant.
  // Les pages d'un PDF scanné, elles, ne sont rendues que pour le tour courant
  // (elles ne sont pas stockées) — d'où la fusion des deux sources ci-dessous.
  const historyImageParts = modelSupportsImages
    ? selectHistoryImageParts(attachments)
    : new Map<string, ImagePromptPart[]>();
  const currentImageParts: ImagePromptPart[] = extractedAttachments.flatMap(
    (a) => a.imageParts ?? [],
  );

  // Itération sur une image générée (« rends le ciel plus bleu ») : la
  // dernière image produite par le modèle est renvoyée avec le message
  // courant. Le format OpenAI ne permet pas d'images dans un message
  // assistant, elles sont donc jointes à la demande de l'utilisateur — c'est
  // exactement ce qu'attendent les modèles d'édition d'image. Limité au
  // message précédent immédiat : au-delà, on ferait grossir (et payer) chaque
  // requête pour une image que l'utilisateur ne regarde plus.
  const previousMessage = recent[recent.length - 2];
  if (modelSupportsImages && previousMessage?.role === "assistant") {
    const previousImages = await db
      .select({ mimeType: generatedImages.mimeType, data: generatedImages.data })
      .from(generatedImages)
      .where(eq(generatedImages.messageId, previousMessage.id))
      .orderBy(asc(generatedImages.createdAt))
      .limit(MAX_REPLAYED_GENERATED_IMAGES);
    currentImageParts.push(
      ...previousImages.map((image) => ({
        type: "image_url" as const,
        image_url: { url: `data:${image.mimeType};base64,${image.data}` },
      })),
    );
  }

  const promptMessages: {
    role: string;
    content: string | ({ type: string; text?: string } | ImagePromptPart)[];
  }[] = recent.map((m) => {
    const text =
      m.role === "user"
        ? promptMessageContent(
            m.content,
            attachmentsByMessage.get(m.id)?.map((a) => ({
              filename: a.filename,
              extractedText: a.extractedText,
            })) ?? [],
          )
        : m.content;
    const imageParts =
      m.id === userMessage.id ? currentImageParts : (historyImageParts.get(m.id) ?? []);
    if (imageParts.length > 0) {
      return {
        role: m.role,
        content: [{ type: "text", text }, ...imageParts],
      };
    }
    return {
      role: m.role,
      content: text,
    };
  });

  return forwardChatCompletion(
    {
      model,
      messages: [
        // Le modèle ne peut produire un fichier que s'il connaît la
        // convention attendue (voir lib/generated-files.ts).
        { role: "system", content: FILE_OUTPUT_SYSTEM_PROMPT },
        ...promptMessages,
      ],
      stream: true,
    },
    {
      userId,
      source: "web",
      extraHeaders: { "X-Conversation-Id": convId },
      onFinish: async ({ text, images }) => {
        if (!text && images.length === 0) return;
        const [assistantMessage] = await db
          .insert(messages)
          .values({
            conversationId: convId!,
            role: "assistant",
            content: text,
            model,
          })
          .returning();
        if (images.length > 0) {
          await storeGeneratedImages(assistantMessage.id, images);
        }
        await db
          .update(conversations)
          .set({ updatedAt: new Date(), model })
          .where(eq(conversations.id, convId!));
      },
    },
  );
}

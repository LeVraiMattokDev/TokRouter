import { NextRequest } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messageAttachments, messages, models } from "@/db/schema";
import {
  attachmentPromptBlock,
  isImage,
  MAX_ATTACHMENT_FILES,
  MAX_TOTAL_ATTACHMENT_BYTES,
  prepareAttachment,
  type ImagePromptPart,
} from "@/lib/attachments";
import { getSession } from "@/lib/session";
import { detectRequestedExportFormat } from "@/lib/file-intent";
import {
  checkModelAndBalance,
  forwardChatCompletion,
  openAiError,
} from "@/lib/openrouter";

export const maxDuration = 300;
export const runtime = "nodejs";

type ParsedChatBody = {
  conversationId?: string;
  model?: string;
  content: string;
  files: File[];
  imageGeneration: boolean;
};

async function parseChatBody(req: NextRequest): Promise<ParsedChatBody> {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    return {
      conversationId: String(form.get("conversationId") ?? "") || undefined,
      model: String(form.get("model") ?? "") || undefined,
      content: String(form.get("content") ?? ""),
      imageGeneration: form.get("imageGeneration") === "true",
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
    imageGeneration?: boolean;
  };
  return {
    conversationId: body.conversationId,
    model: body.model,
    content: body.content ?? "",
    files: [],
    imageGeneration: body.imageGeneration === true,
  };
}

function promptMessageContent(
  content: string,
  attachments: { filename: string; extractedText: string }[],
) {
  const base = content.trim() || "Analyse les fichiers joints.";
  return `${base}${attachmentPromptBlock(attachments)}`;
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
  const { conversationId, model, content, files, imageGeneration } = body;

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

  if (files.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_ATTACHMENT_BYTES) {
    return openAiError(
      413,
      "L'ensemble des fichiers dépasse la limite de 40 Mo.",
      "attachments_too_large",
    );
  }

  const [modelRow] = await db
    .select({ supportsImages: models.supportsImages, providerId: models.providerId })
    .from(models)
    .where(eq(models.id, model))
    .limit(1);
  const modelSupportsImages = modelRow?.supportsImages ?? false;

  if (imageGeneration && modelRow?.providerId) {
    return openAiError(
      400,
      "La génération d'images intégrée est disponible avec les modèles routés par OpenRouter.",
      "image_generation_not_supported",
    );
  }

  // La capacité vision du modèle sert à deux choses : rejeter une image
  // envoyée à un modèle qui ne la supporte pas, et décider si un PDF sans
  // texte extractible (scan) doit être rendu en images plutôt qu'ignoré.
  if (files.length > 0) {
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
          })
          .from(messageAttachments)
          .where(inArray(messageAttachments.messageId, recentIds))
      : [];
  const attachmentsByMessage = new Map<string, typeof attachments>();
  for (const attachment of attachments) {
    const group = attachmentsByMessage.get(attachment.messageId) ?? [];
    group.push(attachment);
    attachmentsByMessage.set(attachment.messageId, group);
  }
  const currentImageParts: ImagePromptPart[] = extractedAttachments.flatMap(
    (a) => a.imageParts ?? [],
  );
  const promptMessages = recent.map((m) => {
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
    if (m.id === userMessage.id && currentImageParts.length > 0) {
      return {
        role: m.role,
        content: [{ type: "text", text }, ...currentImageParts],
      };
    }
    return {
      role: m.role,
      content: text,
    };
  });

  if (imageGeneration) {
    promptMessages.unshift({
      role: "system",
      content: "L'utilisateur a activé le mode de création d'image. Utilise l'outil openrouter:image_generation pour produire une image qui répond précisément à sa demande, puis présente le résultat clairement.",
    });
  }

  const requestedExportFormat = detectRequestedExportFormat(content);
  if (requestedExportFormat) {
    promptMessages.unshift({
      role: "system",
      content: `L'interface TokRouter créera et joindra automatiquement un fichier ${requestedExportFormat.toUpperCase()} à partir de ta réponse. Ne dis pas que tu ne peux pas joindre ou créer ce fichier. Rédige directement son contenu complet et final, sans demander à l'utilisateur de le copier dans un autre logiciel ni de l'exporter lui-même.`,
    });
  }

  return forwardChatCompletion(
    {
      model,
      messages: promptMessages,
      stream: true,
      ...(imageGeneration
        ? { tools: [{ type: "openrouter:image_generation", parameters: { output_format: "png" } }] }
        : {}),
    },
    {
      userId,
      source: "web",
      extraHeaders: { "X-Conversation-Id": convId },
      onFinish: async (fullText) => {
        if (!fullText) return;
        await db.insert(messages).values({
          conversationId: convId!,
          role: "assistant",
          content: fullText,
          model,
        });
        await db
          .update(conversations)
          .set({ updatedAt: new Date(), model })
          .where(eq(conversations.id, convId!));
      },
    },
  );
}

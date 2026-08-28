import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { conversations, generatedImages, messageAttachments, messages } from "@/db/schema";
import { ChatShell, type ChatAttachment } from "@/components/chat-shell";
import { getEnabledModelOptions } from "@/lib/openrouter";
import { getAccessStatus, getSession } from "@/lib/session";
import { getFreeTierCharLimit } from "@/lib/settings";

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ id: string; locale: string }>;
}) {
  const { id } = await params;
  const session = await getSession();
  if (!session) notFound();

  const [conv] = await db
    .select()
    .from(conversations)
    .where(
      and(eq(conversations.id, id), eq(conversations.userId, session.user.id)),
    )
    .limit(1);
  if (!conv) notFound();

  const historyRows = await db
    .select({ id: messages.id, role: messages.role, content: messages.content, model: messages.model })
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(asc(messages.createdAt));
  const ids = historyRows.map((m) => m.id);
  const [attachments, images] = await Promise.all([
    ids.length > 0
      ? db
          .select({
            id: messageAttachments.id,
            messageId: messageAttachments.messageId,
            filename: messageAttachments.filename,
            // Seule la présence compte ici : l'image elle-même est servie par
            // /api/files/attachments/<id>, jamais inlinée dans la page — et
            // jamais chargée depuis la base pour rien.
            hasImage: sql<boolean>`${isNotNull(messageAttachments.dataUrl)}`,
          })
          .from(messageAttachments)
          .where(inArray(messageAttachments.messageId, ids))
          .orderBy(asc(messageAttachments.createdAt))
      : [],
    ids.length > 0
      ? db
          .select({ id: generatedImages.id, messageId: generatedImages.messageId })
          .from(generatedImages)
          .where(inArray(generatedImages.messageId, ids))
          .orderBy(asc(generatedImages.createdAt))
      : [],
  ]);

  const attachmentsByMessage = new Map<string, ChatAttachment[]>();
  for (const attachment of attachments) {
    const group = attachmentsByMessage.get(attachment.messageId) ?? [];
    group.push({
      name: attachment.filename,
      imageUrl: attachment.hasImage ? `/api/files/attachments/${attachment.id}` : undefined,
    });
    attachmentsByMessage.set(attachment.messageId, group);
  }
  const imagesByMessage = new Map<string, string[]>();
  for (const image of images) {
    const group = imagesByMessage.get(image.messageId) ?? [];
    group.push(`/api/files/images/${image.id}`);
    imagesByMessage.set(image.messageId, group);
  }

  const history = historyRows.map((m) => ({
    role: m.role,
    content: m.content,
    model: m.model,
    attachments: attachmentsByMessage.get(m.id) ?? [],
    images: imagesByMessage.get(m.id) ?? [],
  }));

  const { isPaying } = await getAccessStatus(session.user.id);
  const options = await getEnabledModelOptions(isPaying);
  const initialModel = options.some((o) => o.id === conv.model)
    ? conv.model
    : (options[0]?.id ?? "");
  const charLimit = await getFreeTierCharLimit();

  return (
    <ChatShell
      conversationId={id}
      title={conv.title}
      initialMessages={history}
      models={options}
      initialModel={initialModel}
      isPaying={isPaying}
      freeTierCharLimit={charLimit}
    />
  );
}

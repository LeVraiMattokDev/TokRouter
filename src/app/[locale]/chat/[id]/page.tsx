import { and, asc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { conversations, messageAttachments, messages } from "@/db/schema";
import { ChatShell } from "@/components/chat-shell";
import { getEnabledModelOptions } from "@/lib/openrouter";
import { getAccessStatus, getSession } from "@/lib/session";
import { getFreeTierCharLimit } from "@/lib/settings";
import { hasFunding } from "@/lib/teams";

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
  const attachments =
    ids.length > 0
      ? await db
          .select({
            messageId: messageAttachments.messageId,
            filename: messageAttachments.filename,
          })
          .from(messageAttachments)
          .where(inArray(messageAttachments.messageId, ids))
      : [];
  const attachmentsByMessage = new Map<string, string[]>();
  for (const attachment of attachments) {
    const group = attachmentsByMessage.get(attachment.messageId) ?? [];
    group.push(attachment.filename);
    attachmentsByMessage.set(attachment.messageId, group);
  }
  const history = historyRows.map((m) => ({
    role: m.role,
    content: m.content,
    model: m.model,
    attachments: attachmentsByMessage.get(m.id) ?? [],
  }));

  const { isPaying } = await getAccessStatus(session.user.id);
  // Un membre dont l'équipe paie a droit aux mêmes modèles qu'un abonné.
  const funded = await hasFunding(session.user.id, isPaying);
  const options = await getEnabledModelOptions(funded);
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
      isPaying={funded}
      freeTierCharLimit={charLimit}
    />
  );
}

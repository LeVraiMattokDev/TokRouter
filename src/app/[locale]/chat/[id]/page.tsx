import { and, asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { ChatShell } from "@/components/chat-shell";
import { getEnabledModels } from "@/lib/openrouter";
import { getSession } from "@/lib/session";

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

  const history = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(asc(messages.createdAt));

  const enabledModels = await getEnabledModels();
  const options = enabledModels.map((m) => ({ id: m.id, name: m.name }));
  const initialModel = options.some((o) => o.id === conv.model)
    ? conv.model
    : (options[0]?.id ?? "");

  return (
    <ChatShell
      conversationId={id}
      initialMessages={history}
      models={options}
      initialModel={initialModel}
    />
  );
}

import { NextRequest } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { getSession, hasActiveSubscription } from "@/lib/session";
import { forwardChatCompletion, openAiError } from "@/lib/openrouter";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return openAiError(401, "Non authentifié.", "unauthorized");
  const userId = session.user.id;

  if (!(await hasActiveSubscription(userId))) {
    return openAiError(402, "Abonnement requis.", "subscription_required");
  }

  const body = (await req.json()) as {
    conversationId?: string;
    model?: string;
    content?: string;
  };
  const { conversationId, model, content } = body;
  if (!model || !content?.trim()) {
    return openAiError(400, "model et content sont requis.", "invalid_request");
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
    const title = content.trim().slice(0, 60) || "Nouvelle conversation";
    const [conv] = await db
      .insert(conversations)
      .values({ userId, title, model })
      .returning();
    convId = conv.id;
  }

  await db.insert(messages).values({
    conversationId: convId,
    role: "user",
    content: content.trim(),
  });

  // Historique (40 derniers messages)
  const history = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, convId))
    .orderBy(asc(messages.createdAt));
  const recent = history.slice(-40);

  return forwardChatCompletion(
    { model, messages: recent, stream: true },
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

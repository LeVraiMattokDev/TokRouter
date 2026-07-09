import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { usageRecords } from "@/db/schema";
import { hasActiveSubscription } from "./session";
import { getFreeTierCharLimit, getFreeTierMsgLimit } from "./settings";

/**
 * Checks if the user is on the free tier. If so, enforces the configurable messages/day limit
 * and character limit per message.
 * Returns null if allowed, or a Response object with the appropriate error.
 */
export async function checkFreeTierLimits(
  userId: string,
  messageContent: string,
  format: "openai" | "anthropic" | "web" = "web",
): Promise<Response | null> {
  const isSubscribed = await hasActiveSubscription(userId);
  if (isSubscribed) {
    return null; // Subscribed users have no free tier limits
  }

  const [charLimit, msgLimit] = await Promise.all([
    getFreeTierCharLimit(),
    getFreeTierMsgLimit(),
  ]);

  // Free Tier limit: characters per message
  if (messageContent.length > charLimit) {
    const errorMsg =
      format === "web"
        ? `Message trop long. La version gratuite est limitée à ${charLimit} caractères.`
        : `Message too long. The free tier is limited to ${charLimit} characters.`;
    
    if (format === "anthropic") {
      const { anthropicError } = await import("./anthropic-compat");
      return anthropicError(400, "invalid_request_error", errorMsg);
    } else {
      const { openAiError } = await import("./openrouter");
      return openAiError(400, errorMsg, "message_too_long");
    }
  }

  // Free Tier limit: messages per day
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(usageRecords)
    .where(
      and(
        eq(usageRecords.userId, userId),
        gt(usageRecords.createdAt, startOfToday),
      ),
    );

  const usageCount = row?.count ?? 0;
  if (usageCount >= msgLimit) {
    const errorMsg =
      format === "web"
        ? `Vous avez atteint votre limite de ${msgLimit} messages gratuits pour aujourd'hui.`
        : `Daily message limit reached. The free tier is limited to ${msgLimit} messages per day.`;

    if (format === "anthropic") {
      const { anthropicError } = await import("./anthropic-compat");
      return anthropicError(429, "invalid_request_error", errorMsg);
    } else {
      const { openAiError } = await import("./openrouter");
      return openAiError(429, errorMsg, "daily_limit_reached");
    }
  }

  return null;
}

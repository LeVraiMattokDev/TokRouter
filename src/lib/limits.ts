import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { usageRecords } from "@/db/schema";
import { getAccessStatus } from "./session";
import { getFreeTierCharLimit, getFreeTierMsgLimit } from "./settings";

/**
 * Checks if the user is on the free tier (not subscribed AND no credit
 * balance). If so, enforces the configurable messages/day limit and
 * character limit per message.
 * Returns null if allowed, or a Response object with the appropriate error.
 */
export async function checkFreeTierLimits(
  userId: string,
  messageContent: string,
  format: "openai" | "anthropic" | "web" = "web",
): Promise<Response | null> {
  const { isPaying } = await getAccessStatus(userId);
  // Import différé : `teams` tire la couche base de données, et ce module est
  // aussi chargé par des chemins qui n'ont pas d'équipe à arbitrer.
  const { hasFunding } = await import("./teams");
  if (await hasFunding(userId, isPaying)) {
    // Abonné, crédité, ou couvert par la cagnotte de son équipe : aucune
    // limite de version gratuite.
    return null;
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

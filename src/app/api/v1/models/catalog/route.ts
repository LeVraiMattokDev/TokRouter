import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { models } from "@/db/schema";
import { verifyApiKey } from "@/lib/api-keys";
import { estimateDisplayRates, openAiError } from "@/lib/openrouter";
import { getMarginPercent } from "@/lib/settings";
import { checkApiRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

/**
 * Catalogue enrichi des modèles disponibles, spécifique à TokRouter (TokCode
 * et autres clients qui veulent choisir un modèle en connaissance de cause).
 * Volontairement distinct de `GET /api/v1/models`, qui doit rester un miroir
 * fidèle de l'API OpenAI réelle (mêmes champs, rien de plus) pour ne pas
 * dégrader ce contrat de compatibilité SDK — cet endpoint-ci peut évoluer
 * librement.
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const rawKey = authHeader.replace(/^Bearer\s+/i, "");
  const apiKey = rawKey ? await verifyApiKey(rawKey) : null;
  if (!apiKey) {
    return openAiError(401, "Incorrect API key provided.", "invalid_api_key");
  }

  const rateLimit = await checkApiRateLimit(`apikey:${apiKey.id}`);
  if (!rateLimit.allowed) {
    return Response.json(
      {
        error: {
          message: `Rate limit exceeded: ${rateLimit.limit} requests/minute. Try again shortly.`,
          type: "rate_limit_error",
          code: "rate_limit_exceeded",
          param: null,
        },
      },
      {
        status: 429,
        headers: {
          ...rateLimitHeaders(rateLimit),
          "Retry-After": String(Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)),
        },
      },
    );
  }

  const margin = await getMarginPercent();
  const enabled = await db
    .select({
      id: models.id,
      apiAlias: models.apiAlias,
      displayName: models.displayName,
      name: models.name,
      category: models.category,
      contextLength: models.contextLength,
      promptPrice: models.promptPrice,
      completionPrice: models.completionPrice,
      promptCreditPrice: models.promptCreditPrice,
      completionCreditPrice: models.completionCreditPrice,
      supportsImages: models.supportsImages,
      supportsTools: models.supportsTools,
      supportsReasoning: models.supportsReasoning,
      chatBaseCredits: models.chatBaseCredits,
      freeTierAccess: models.freeTierAccess,
    })
    .from(models)
    .where(eq(models.enabled, true))
    .orderBy(models.category, models.name);

  return Response.json(
    {
      object: "list",
      data: enabled.map((m) => {
        const { promptRate, completionRate } = estimateDisplayRates(m, margin);
        return {
          // Un alias public remplace l'id réel ici aussi — mêmes règles que
          // GET /api/v1/models (voir ce fichier pour le raisonnement complet).
          id: m.apiAlias ?? m.id,
          display_name: m.displayName ?? m.name,
          category: m.category,
          context_length: m.contextLength,
          prompt_credit_price_per_million: promptRate,
          completion_credit_price_per_million: completionRate,
          supports_images: m.supportsImages,
          supports_tools: m.supportsTools,
          supports_reasoning: m.supportsReasoning,
          chat_base_credits: m.chatBaseCredits === null ? null : Number(m.chatBaseCredits),
          free_tier_access: m.freeTierAccess,
        };
      }),
    },
    { headers: rateLimitHeaders(rateLimit) },
  );
}

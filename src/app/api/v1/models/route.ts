import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { estimateDisplayRates, getEnabledModels, openAiError } from "@/lib/openrouter";
import { getMarginPercent } from "@/lib/settings";
import { checkApiRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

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

  const [enabled, margin] = await Promise.all([getEnabledModels(), getMarginPercent()]);
  return Response.json({
    object: "list",
    data: enabled.map((m) => {
      const { promptRate, completionRate } = estimateDisplayRates(m, margin);
      return {
        // Les champs OpenAI historiques restent inchangés. Les métadonnées
        // TokRouter additionnelles sont optionnelles pour les SDK classiques
        // et donnent à PinLLM un catalogue utilisable sans prix codé en dur.
        id: m.apiAlias ?? m.id,
        object: "model",
        created: Math.floor(m.createdAt.getTime() / 1000),
        owned_by: m.apiAlias ? "tokrouter" : (m.id.split("/")[0] ?? "tokrouter"),
        display_name: m.displayName ?? m.name,
        context_length: m.contextLength,
        prompt_credit_price_per_million: promptRate,
        completion_credit_price_per_million: completionRate,
        chat_base_credits: m.chatBaseCredits === null ? null : Number(m.chatBaseCredits),
        capabilities: {
          tools: m.supportsTools,
          vision: m.supportsImages,
          reasoning: m.supportsReasoning,
        },
        available: m.enabled,
      };
    }),
  }, { headers: rateLimitHeaders(rateLimit) });
}

import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { issuePinllmEntitlement } from "@/lib/pinllm-entitlements";
import {
  checkPinllmEntitlementRateLimit,
  rateLimitHeaders,
} from "@/lib/rate-limit";
import { openAiError } from "@/lib/openrouter";

export const dynamic = "force-dynamic";

/**
 * Contrat signé consommé par PinLLM.
 *
 * Une erreur de configuration ou une indisponibilité serveur retourne 503,
 * jamais un entitlement `inactive`, afin que PinLLM conserve sa dernière
 * licence valide hors ligne au lieu de désactiver abusivement des fonctions.
 */
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const rawKey = authHeader.replace(/^Bearer\s+/i, "");
  const apiKey = rawKey ? await verifyApiKey(rawKey) : null;
  if (!apiKey) {
    return openAiError(401, "Incorrect API key provided.", "invalid_api_key");
  }

  const rateLimit = await checkPinllmEntitlementRateLimit(
    `pinllm-entitlement:${apiKey.id}`,
  );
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

  try {
    const entitlement = await issuePinllmEntitlement({
      userId: apiKey.userId,
      apiKeyId: apiKey.id,
    });
    return Response.json(entitlement, {
      headers: {
        ...rateLimitHeaders(rateLimit),
        "Cache-Control": "private, max-age=0, no-store",
      },
    });
  } catch {
    return openAiError(
      503,
      "PinLLM entitlement service is temporarily unavailable. Keep the last valid signed entitlement and retry later.",
      "entitlements_unavailable",
    );
  }
}


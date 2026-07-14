import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { anthropicError } from "@/lib/anthropic-compat";
import { checkApiRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

/**
 * Estimation du nombre de tokens (~4 caractères / token). Suffisant pour les
 * clients (Claude Code s'en sert pour jauger le contexte), sans coût upstream.
 */
export async function POST(req: NextRequest) {
  const key =
    req.headers.get("x-api-key") ??
    (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const apiKey = await verifyApiKey(key);
  if (!apiKey) {
    return anthropicError(401, "authentication_error", "Invalid API key.");
  }

  const rateLimit = await checkApiRateLimit(`apikey:${apiKey.id}`);
  if (!rateLimit.allowed) {
    return Response.json(
      {
        type: "error",
        error: {
          type: "rate_limit_error",
          message: `Rate limit exceeded: ${rateLimit.limit} requests/minute. Try again shortly.`,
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return anthropicError(400, "invalid_request_error", "Invalid JSON body.");
  }

  const chars = JSON.stringify(body).length;
  return Response.json(
    { input_tokens: Math.max(1, Math.ceil(chars / 4)) },
    { headers: rateLimitHeaders(rateLimit) },
  );
}

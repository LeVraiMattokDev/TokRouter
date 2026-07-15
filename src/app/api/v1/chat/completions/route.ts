import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { forwardChatCompletion, openAiError } from "@/lib/openrouter";
import { checkApiRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

type ChatMessagePart = { type?: string; text?: string };
type ChatMessage = { role?: string; content?: string | ChatMessagePart[] };

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const rawKey = authHeader.replace(/^Bearer\s+/i, "");
  const apiKey = rawKey ? await verifyApiKey(rawKey) : null;
  if (!apiKey) {
    return openAiError(
      401,
      "Incorrect API key provided. You can find your API key in your TokRouter settings.",
      "invalid_api_key",
    );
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

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return openAiError(400, "Invalid JSON body.", "invalid_request");
  }
  if (typeof body.model !== "string" || !Array.isArray(body.messages)) {
    return openAiError(
      400,
      "`model` (string) and `messages` (array) are required.",
      "invalid_request",
    );
  }

  // Extract message content for limit checking
  const messages = body.messages as ChatMessage[];
  const userMessages = messages.filter((m) => m?.role === "user");
  const lastUserMsg = userMessages[userMessages.length - 1];
  let lastContent = "";
  if (lastUserMsg) {
    if (typeof lastUserMsg.content === "string") {
      lastContent = lastUserMsg.content;
    } else if (Array.isArray(lastUserMsg.content)) {
      lastContent = lastUserMsg.content
        .map((p) => (p && typeof p === "object" && p.type === "text" && typeof p.text === "string" ? p.text : ""))
        .join("");
    }
  }

  const { checkFreeTierLimits } = await import("@/lib/limits");
  const limitError = await checkFreeTierLimits(apiKey.userId, lastContent, "openai");
  if (limitError) return limitError;

  return forwardChatCompletion(body, {
    userId: apiKey.userId,
    apiKeyId: apiKey.id,
    source: "api",
    extraHeaders: rateLimitHeaders(rateLimit),
  });
}

import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { forwardChatCompletion, openAiError } from "@/lib/openrouter";
import { hasActiveSubscription } from "@/lib/session";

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

  if (!(await hasActiveSubscription(apiKey.userId))) {
    return openAiError(
      402,
      "An active subscription is required to use the API.",
      "subscription_required",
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

  return forwardChatCompletion(body, {
    userId: apiKey.userId,
    apiKeyId: apiKey.id,
    source: "api",
  });
}

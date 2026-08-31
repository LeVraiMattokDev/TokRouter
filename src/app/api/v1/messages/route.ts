import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import {
  anthropicError,
  anthropicToOpenAI,
  createAnthropicStreamTransformer,
  openAIResponseToAnthropic,
  type AnthropicRequest,
} from "@/lib/anthropic-compat";
import { settleStreamOnDisconnect } from "@/lib/stream-billing";
import {
  checkModelAndBalance,
  getBillingConfigurationError,
  recordUsageAndDebit,
  resolveModelAlias,
  resolveModelUpstream,
} from "@/lib/openrouter";
import { checkApiRateLimit, rateLimitHeaders } from "@/lib/rate-limit";

export const maxDuration = 300;

/** Clé acceptée en `x-api-key` (style Anthropic) ou `Authorization: Bearer`. */
function extractKey(req: NextRequest): string {
  const xApiKey = req.headers.get("x-api-key");
  if (xApiKey) return xApiKey;
  return (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
}

export async function POST(req: NextRequest) {
  const apiKey = await verifyApiKey(extractKey(req));
  if (!apiKey) {
    return anthropicError(
      401,
      "authentication_error",
      "Invalid API key. Create one in your TokRouter settings.",
    );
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

  let body: AnthropicRequest;
  try {
    body = await req.json();
  } catch {
    return anthropicError(400, "invalid_request_error", "Invalid JSON body.");
  }
  if (typeof body.model !== "string" || !Array.isArray(body.messages)) {
    return anthropicError(
      400,
      "invalid_request_error",
      "`model` (string) and `messages` (array) are required.",
    );
  }

  // Extract message content for limit checking
  const userMessages = body.messages.filter((m) => m?.role === "user");
  const lastUserMsg = userMessages[userMessages.length - 1];
  let lastContent = "";
  if (lastUserMsg) {
    if (typeof lastUserMsg.content === "string") {
      lastContent = lastUserMsg.content;
    } else if (Array.isArray(lastUserMsg.content)) {
      lastContent = lastUserMsg.content
        .map((p) => {
          if (typeof p === "string") return p;
          if (p && typeof p === "object" && p.type === "text" && typeof p.text === "string") return p.text;
          return "";
        })
        .join("");
    }
  }

  const { checkFreeTierLimits } = await import("@/lib/limits");
  const limitError = await checkFreeTierLimits(apiKey.userId, lastContent, "anthropic");
  if (limitError) return limitError;

  // Si l'appelant a utilisé un alias public (voir models.apiAlias), on le
  // résout une seule fois ici vers l'id réel — tout le reste (facturation,
  // routage, corps envoyé à l'upstream) utilise ensuite cet id résolu.
  const modelId = await resolveModelAlias(body.model);

  const accessError = await checkModelAndBalance(modelId, apiKey.userId);
  if (accessError) {
    const status = accessError.status;
    const detail = (await accessError.json()) as {
      error?: { message?: string };
    };
    return anthropicError(
      status,
      status === 404 ? "not_found_error" : "invalid_request_error",
      detail.error?.message ?? "Request rejected.",
    );
  }

  const billingError = await getBillingConfigurationError(modelId);
  if (billingError) {
    return anthropicError(503, "api_error", billingError);
  }

  let upstreamConfig: Awaited<ReturnType<typeof resolveModelUpstream>>;
  try {
    upstreamConfig = await resolveModelUpstream(modelId);
  } catch {
    return anthropicError(
      503,
      "api_error",
      "The provider configured for this model is unavailable.",
    );
  }
  const { baseUrl, headers, providerName } = upstreamConfig;
  const openaiBody: Record<string, unknown> = { ...anthropicToOpenAI(body), model: modelId, usage: { include: true } };
  if (body.stream === true) {
    openaiBody.stream_options = { include_usage: true };
  }
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(openaiBody),
      signal: AbortSignal.timeout(290_000),
    });
  } catch {
    return anthropicError(
      502,
      "api_error",
      `The model provider "${providerName}" is temporarily unreachable.`,
    );
  }

  if (!upstream.ok) {
    if (upstream.status === 401 || upstream.status === 403) {
      console.error(
        `${providerName} a refusé la clé serveur (${upstream.status}). Vérifier la configuration et redémarrer le serveur.`,
      );
      return anthropicError(
        502,
        "api_error",
        `Server misconfiguration: the "${providerName}" key is missing or invalid. Contact the administrator.`,
      );
    }
    const text = await upstream.text();
    let message = text.slice(0, 500);
    try {
      message = JSON.parse(text)?.error?.message ?? message;
    } catch {
      // texte brut conservé
    }
    return anthropicError(upstream.status, "api_error", message);
  }

  // --- Non streamé ---------------------------------------------------------
  if (body.stream !== true) {
    const json = await upstream.json();
    if (json.usage) {
      await recordUsageAndDebit({
        userId: apiKey.userId,
        apiKeyId: apiKey.id,
        source: "api",
        modelId,
        usage: json.usage,
      });
    }
    // Toujours body.model (ce que l'appelant a demandé, alias inclus),
    // jamais json.model (l'id réel renvoyé par l'upstream).
    json.model = body.model;
    return Response.json(openAIResponseToAnthropic(json), {
      headers: rateLimitHeaders(rateLimit),
    });
  }

  // --- Streamé : traduction SSE OpenAI → SSE Anthropic ----------------------
  const transformer = createAnthropicStreamTransformer({
    model: body.model,
    onDone: async (usage) => {
      if (usage) {
        await recordUsageAndDebit({
          userId: apiKey.userId,
          apiKeyId: apiKey.id,
          source: "api",
          modelId,
          usage,
        });
      }
    },
  });

  // Même garantie que la route OpenAI : sans ce drain, un client qui raccroche
  // avant le dernier événement échappe entièrement à la facturation.
  return new Response(settleStreamOnDisconnect(upstream.body!, transformer), {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...rateLimitHeaders(rateLimit),
    },
  });
}

import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { issuePinllmEntitlement } from "@/lib/pinllm-entitlements";
import {
  checkPinllmEntitlementRateLimit,
  rateLimitHeaders,
} from "@/lib/rate-limit";
import { openAiError } from "@/lib/openrouter";

export const dynamic = "force-dynamic";

const LOCAL_TOOL_ACTIONS = new Set([
  "create_file",
  "edit_file",
  "apply_patch",
  "move_path",
  "delete_path",
  "execute_command",
  "git_commit",
  "plugin_tool",
]);

/**
 * Décision de permission consommée par PinLLM avant une action locale sensible.
 * Le serveur ne reçoit jamais ni chemin, ni commande, ni contenu de workspace:
 * il tranche uniquement la capacité commerciale `pinCode` de la clé appelante.
 */
export async function GET(req: NextRequest) {
  const capability = req.nextUrl.searchParams.get("capability");
  const action = req.nextUrl.searchParams.get("action");
  if (capability !== "local_tools" || !action || !LOCAL_TOOL_ACTIONS.has(action)) {
    return openAiError(400, "Unsupported PinLLM permission request.", "invalid_request_error");
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const rawKey = authHeader.replace(/^Bearer\s+/i, "");
  const apiKey = rawKey ? await verifyApiKey(rawKey) : null;
  if (!apiKey) {
    return openAiError(401, "Incorrect API key provided.", "invalid_api_key");
  }

  const rateLimit = await checkPinllmEntitlementRateLimit(
    `pinllm-permission:${apiKey.id}`,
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
    const allowed = entitlement.status === "active" && entitlement.featureCodes.includes("pinCode");
    return Response.json(
      {
        contractVersion: 1,
        allowed,
        expiresAt: entitlement.expiresAt,
        reasonCode: allowed ? "pin_code_entitled" : "pin_code_not_entitled",
      },
      { headers: { ...rateLimitHeaders(rateLimit), "Cache-Control": "private, max-age=0, no-store" } },
    );
  } catch {
    return openAiError(
      503,
      "PinLLM permission service is temporarily unavailable. Do not allow the sensitive action until it can be checked.",
      "permissions_unavailable",
    );
  }
}

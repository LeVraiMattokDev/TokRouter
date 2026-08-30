import { publicPinllmKeySet } from "@/lib/pinllm-entitlements";
import { openAiError } from "@/lib/openrouter";

export const dynamic = "force-dynamic";

/** Jeu de clés de vérification public, sans secret ni donnée utilisateur. */
export async function GET() {
  try {
    return Response.json(publicPinllmKeySet(), {
      headers: {
        "Cache-Control": "public, max-age=300, stale-while-revalidate=300",
      },
    });
  } catch {
    return openAiError(
      503,
      "PinLLM entitlement verification keys are temporarily unavailable.",
      "entitlements_unavailable",
    );
  }
}


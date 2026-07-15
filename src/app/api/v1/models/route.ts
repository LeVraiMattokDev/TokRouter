import { NextRequest } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { getEnabledModels, openAiError } from "@/lib/openrouter";

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const rawKey = authHeader.replace(/^Bearer\s+/i, "");
  const apiKey = rawKey ? await verifyApiKey(rawKey) : null;
  if (!apiKey) {
    return openAiError(401, "Incorrect API key provided.", "invalid_api_key");
  }

  const enabled = await getEnabledModels();
  return Response.json({
    object: "list",
    data: enabled.map((m) => ({
      // Un alias public (Admin → Modèles) remplace entièrement l'id réel ici
      // — l'appelant ne doit voir que le nom choisi par l'admin, jamais
      // l'identifiant interne (ex: "openai/gpt-4o").
      id: m.apiAlias ?? m.id,
      object: "model",
      created: Math.floor(m.createdAt.getTime() / 1000),
      owned_by: m.apiAlias ? "tokrouter" : (m.id.split("/")[0] ?? "tokrouter"),
      display_name: m.displayName ?? m.name,
    })),
  });
}

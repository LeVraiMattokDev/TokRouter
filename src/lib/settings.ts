import { db } from "@/db";
import { settings } from "@/db/schema";
import { eq } from "drizzle-orm";

const DEFAULTS: Record<string, string> = {
  // Marge globale en % appliquée sur le coût OpenRouter
  margin_percent: "30",
  // Prix d'un crédit en centimes d'euro pour les recharges à la carte
  topup_cents_per_credit: "100",
  // Frais fixe en crédits appliqué à chaque chat/requête, avant override modèle
  chat_base_credits: "0",
  // Limite de caractères par message en version gratuite
  free_tier_char_limit: "100",
  // Limite de messages gratuits par jour en version gratuite
  free_tier_msg_limit: "5",
  // Nombre max de requêtes API par minute et par clé API
  api_rate_limit_per_minute: "60",
  // Contrat PinLLM : TTL court de cache signé et limite indépendante.
  pinllm_entitlement_ttl_seconds: "900",
  pinllm_entitlement_rate_limit_per_minute: "30",
  // Message d'incident affiché sur /status. Vide = aucun incident en cours.
  status_incident_message: "",
};

export async function getSetting(key: string): Promise<string> {
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, key))
    .limit(1);
  return row?.value ?? DEFAULTS[key] ?? "";
}

export async function setSetting(key: string, value: string) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

export async function getMarginPercent(): Promise<number> {
  const raw = await getSetting("margin_percent");
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 30;
}

export async function getTopupCentsPerCredit(): Promise<number> {
  const raw = await getSetting("topup_cents_per_credit");
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 100;
}

export async function getChatBaseCredits(): Promise<number> {
  const raw = await getSetting("chat_base_credits");
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export async function getFreeTierCharLimit(): Promise<number> {
  const raw = await getSetting("free_tier_char_limit");
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 100;
}

export async function getFreeTierMsgLimit(): Promise<number> {
  const raw = await getSetting("free_tier_msg_limit");
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 5;
}

export async function getApiRateLimitPerMinute(): Promise<number> {
  const raw = await getSetting("api_rate_limit_per_minute");
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 60;
}

export async function getPinllmEntitlementTtlSeconds(): Promise<number> {
  const raw = await getSetting("pinllm_entitlement_ttl_seconds");
  const n = Number(raw);
  // 60 s à 1 h : assez court pour une révocation, assez long pour l'offline.
  return Number.isFinite(n) && n >= 60 && n <= 3600 ? Math.round(n) : 900;
}

export async function getPinllmEntitlementRateLimitPerMinute(): Promise<number> {
  const raw = await getSetting("pinllm_entitlement_rate_limit_per_minute");
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 && n <= 600 ? Math.round(n) : 30;
}

/** Message d'incident affiché sur /status. Chaîne vide = aucun incident. */
export async function getStatusIncidentMessage(): Promise<string> {
  return getSetting("status_incident_message");
}

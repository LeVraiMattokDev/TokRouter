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
  // Durées de conservation, en mois. Elles pilotent la purge réelle
  // (`src/lib/maintenance.ts`) ET le texte affiché sur la politique de
  // confidentialité : les deux lisent cette même source, pour qu'une durée
  // annoncée ne puisse plus diverger de la purge appliquée.
  retention_conversation_months: "12",
  retention_usage_months: "12",
  retention_technical_months: "6",
  // Pièces comptables : 10 ans (obligation de conservation).
  retention_billing_months: "120",
  // Compte rendu JSON du dernier passage de maintenance, affiché dans l'admin.
  last_maintenance_report: "",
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

/**
 * Durées de conservation, en mois.
 *
 * Source unique : la purge (`src/lib/maintenance.ts`) et le texte public de la
 * politique de confidentialité lisent ces mêmes valeurs. Avant, la politique
 * annonçait des durées écrites en dur dans une page tandis qu'aucune purge
 * n'existait — l'écart n'était détectable qu'en lisant les deux fichiers.
 */
export type RetentionMonths = {
  conversationMonths: number;
  usageMonths: number;
  technicalMonths: number;
  billingMonths: number;
};

function positiveMonths(raw: string, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 && n <= 600 ? Math.round(n) : fallback;
}

export async function getRetentionMonths(): Promise<RetentionMonths> {
  const [conversation, usage, technical, billing] = await Promise.all([
    getSetting("retention_conversation_months"),
    getSetting("retention_usage_months"),
    getSetting("retention_technical_months"),
    getSetting("retention_billing_months"),
  ]);
  return {
    conversationMonths: positiveMonths(conversation, 12),
    usageMonths: positiveMonths(usage, 12),
    technicalMonths: positiveMonths(technical, 6),
    billingMonths: positiveMonths(billing, 120),
  };
}

/** Dernier compte rendu de maintenance, ou null si aucun passage enregistré. */
export async function getLastMaintenanceReport(): Promise<unknown | null> {
  const raw = await getSetting("last_maintenance_report");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function setLastMaintenanceReport(report: unknown): Promise<void> {
  await setSetting("last_maintenance_report", JSON.stringify(report));
}

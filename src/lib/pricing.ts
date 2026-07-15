import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans } from "@/db/schema";
import {
  getApiRateLimitPerMinute,
  getChatBaseCredits,
  getFreeTierCharLimit,
  getFreeTierMsgLimit,
  getMarginPercent,
  getTopupCentsPerCredit,
} from "./settings";

/**
 * Point d'accès unique aux données de tarification publiques. Utilisé par la
 * landing page et /pricing (qui gère aussi bien la vitrine publique que le
 * flux d'abonnement une fois connecté — /subscribe n'est plus qu'une
 * redirection vers cette page) : toutes deux lisent exactement la même
 * requête pour éviter toute divergence entre ce qui est affiché et ce qui est
 * réellement facturé (plans, marge, recharge, limites gratuites).
 */

/** Montant minimum/maximum (en euros) pour une recharge de crédits à la carte.
 *  Doit rester identique à la validation de /api/stripe/topup. */
export const TOPUP_MIN_EUROS = 10;
export const TOPUP_MAX_EUROS = 500;

export async function getActivePlans() {
  return db
    .select()
    .from(plans)
    .where(eq(plans.active, true))
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));
}

export async function getPricingConfig() {
  const [
    marginPercent,
    topupCentsPerCredit,
    chatBaseCredits,
    freeTierCharLimit,
    freeTierMsgLimit,
    apiRateLimitPerMinute,
  ] = await Promise.all([
    getMarginPercent(),
    getTopupCentsPerCredit(),
    getChatBaseCredits(),
    getFreeTierCharLimit(),
    getFreeTierMsgLimit(),
    getApiRateLimitPerMinute(),
  ]);
  return {
    marginPercent,
    topupCentsPerCredit,
    topupMinEuros: TOPUP_MIN_EUROS,
    topupMaxEuros: TOPUP_MAX_EUROS,
    chatBaseCredits,
    freeTierCharLimit,
    freeTierMsgLimit,
    apiRateLimitPerMinute,
  };
}

export async function getPublicPricingData() {
  const [activePlans, config] = await Promise.all([
    getActivePlans(),
    getPricingConfig(),
  ]);
  return { plans: activePlans, config };
}

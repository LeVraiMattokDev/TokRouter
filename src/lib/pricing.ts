import { and, asc, eq } from "drizzle-orm";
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

/**
 * Offres actives d'une catégorie donnée.
 *
 * Le `kind` n'est pas cosmétique : une offre d'équipe a un prix **par siège**
 * et des crédits par siège. Souscrite comme un abonnement personnel, elle
 * facturerait un tarif d'équipe pour une personne et créditerait un forfait
 * pensé pour plusieurs. Les deux catalogues ne doivent donc jamais se
 * mélanger, ni à l'affichage ni au paiement.
 */
export async function getActivePlans(kind: "individual" | "team" = "individual") {
  return db
    .select()
    .from(plans)
    .where(and(eq(plans.active, true), eq(plans.kind, kind)))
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
  const [activePlans, teamPlans, config] = await Promise.all([
    getActivePlans("individual"),
    getActivePlans("team"),
    getPricingConfig(),
  ]);
  return { plans: activePlans, teamPlans, config };
}

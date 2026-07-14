import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";

let stripeClient: Stripe | null = null;

/** Préfixe des abonnements accordés manuellement par un admin (pas de contrepartie Stripe réelle). */
export const ADMIN_FORCED_PREFIX = "admin_forced_";

/** Un abonnement "admin_forced_*" n'existe pas côté Stripe : il ne faut jamais l'appeler via l'API. */
export function isAdminForcedSubscription(stripeSubscriptionId: string): boolean {
  return stripeSubscriptionId.startsWith(ADMIN_FORCED_PREFIX);
}

/**
 * Vrai si l'erreur Stripe signifie que l'objet visé (produit, prix, abonnement…)
 * n'existe plus côté Stripe — typiquement un identifiant issu d'un autre mode
 * (test/live) ou supprimé manuellement dans le dashboard.
 */
export function isStripeResourceMissing(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "resource_missing"
  );
}

/** Le client enregistré ne fait plus partie du compte Stripe actuellement configuré. */
export function isStripeCustomerMissing(err: unknown): boolean {
  return (
    isStripeResourceMissing(err) &&
    typeof err === "object" &&
    err !== null &&
    "param" in err &&
    (err as { param?: string }).param === "customer"
  );
}

/** Client Stripe paresseux — n'exige la clé qu'au premier usage réel. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error(
      "STRIPE_SECRET_KEY manquant (activer DEV_MODE=true pour développer sans Stripe)",
    );
  }
  stripeClient ??= new Stripe(key);
  return stripeClient;
}

/**
 * Retourne l'id client Stripe de l'utilisateur, en le créant si besoin.
 *
 * Vérifie que l'id stocké existe encore côté Stripe : un id issu d'un autre
 * mode (test/live) ou supprimé manuellement dans le dashboard provoquerait
 * sinon une erreur "No such customer" à chaque tentative de paiement.
 */
export async function getOrCreateStripeCustomer(userId: string) {
  const [u] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  if (!u) throw new Error("Utilisateur introuvable");

  if (u.stripeCustomerId) {
    try {
      const existing = await getStripe().customers.retrieve(u.stripeCustomerId);
      if (!existing.deleted) return u.stripeCustomerId;
    } catch (err) {
      if (!isStripeResourceMissing(err)) throw err;
    }
  }

  const customer = await getStripe().customers.create({
    email: u.email,
    name: u.name,
    metadata: { userId },
  });
  await db
    .update(userTable)
    .set({ stripeCustomerId: customer.id })
    .where(eq(userTable.id, userId));
  return customer.id;
}

/**
 * Remplace explicitement l'identifiant Stripe mémorisé. Utile si le compte
 * Stripe a été changé entre la vérification et la création du Checkout.
 */
export async function recreateStripeCustomer(userId: string) {
  const [u] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  if (!u) throw new Error("Utilisateur introuvable");

  const customer = await getStripe().customers.create({
    email: u.email,
    name: u.name,
    metadata: { userId },
  });
  await db
    .update(userTable)
    .set({ stripeCustomerId: customer.id })
    .where(eq(userTable.id, userId));
  return customer.id;
}

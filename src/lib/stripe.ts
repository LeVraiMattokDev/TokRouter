import Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";

let stripeClient: Stripe | null = null;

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

/** Retourne l'id client Stripe de l'utilisateur, en le créant si besoin. */
export async function getOrCreateStripeCustomer(userId: string) {
  const [u] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  if (!u) throw new Error("Utilisateur introuvable");
  if (u.stripeCustomerId) return u.stripeCustomerId;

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

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { plans, teams } from "@/db/schema";
import { isDevMode } from "./dev-mode";
import { grantTeamCredits, syncTeamSeats } from "./teams";
import { getStripe, isStripeCustomerMissing } from "./stripe";

/**
 * Facturation d'équipe : un abonnement Stripe dont la **quantité** est le
 * nombre de sièges. Ajouter ou retirer un membre ajuste cette quantité au
 * prorata plutôt que de créer un second abonnement.
 *
 * `plans.creditsPerMonth` et `plans.priceCents` s'entendent par siège quand
 * `plans.kind` vaut `team` : les crédits accordés à chaque échéance valent
 * donc `creditsPerMonth × sièges`.
 */

const DEV_PREFIX = "dev_team_";

export function isDevTeamSubscription(id: string | null): boolean {
  return !!id && id.startsWith(DEV_PREFIX);
}

/** Le plan d'équipe rattaché, avec ce qu'il faut pour facturer et créditer. */
async function teamPlan(planId: string | null) {
  if (!planId) return null;
  const [plan] = await db
    .select({
      id: plans.id,
      name: plans.name,
      kind: plans.kind,
      stripePriceId: plans.stripePriceId,
      creditsPerMonth: plans.creditsPerMonth,
    })
    .from(plans)
    .where(eq(plans.id, planId))
    .limit(1);
  if (!plan || plan.kind !== "team") return null;
  return plan;
}

/**
 * Ouvre un paiement pour l'offre d'équipe choisie.
 *
 * En `DEV_MODE`, aucun appel Stripe : l'équipe est activée pour 30 jours et
 * créditée immédiatement, exactement comme le parcours individuel — sans quoi
 * il serait impossible d'essayer la fonctionnalité sans compte Stripe.
 */
export async function startTeamCheckout(opts: {
  teamId: string;
  planId: string;
  actorId: string;
  appUrl: string;
}): Promise<{ url: string | null }> {
  const [team] = await db.select().from(teams).where(eq(teams.id, opts.teamId)).limit(1);
  if (!team) throw new Error("TEAM_NOT_FOUND");
  const plan = await teamPlan(opts.planId);
  if (!plan) throw new Error("PLAN_NOT_A_TEAM_PLAN");

  const seats = await syncTeamSeats(opts.teamId);

  if (isDevMode()) {
    const periodEnd = new Date(Date.now() + 30 * 24 * 3600 * 1000);
    await db
      .update(teams)
      .set({
        planId: plan.id,
        status: "active",
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
        stripeSubscriptionId: `${DEV_PREFIX}${opts.teamId}`,
        updatedAt: new Date(),
      })
      .where(eq(teams.id, opts.teamId));
    await grantTeamCredits({
      teamId: opts.teamId,
      actorId: opts.actorId,
      amount: Number(plan.creditsPerMonth) * seats,
      description: `${plan.name} — ${seats} siège(s), mode développement`,
      ref: `dev-team:${opts.teamId}:${periodEnd.toISOString().slice(0, 10)}`,
    });
    return { url: null };
  }

  const metadata = { teamId: opts.teamId, planId: plan.id };
  const create = (customer: string) =>
    getStripe().checkout.sessions.create({
      customer,
      mode: "subscription",
      // La quantité EST le nombre de sièges : c'est ce qui rend l'ajustement
      // au prorata possible sans toucher au reste de l'abonnement.
      line_items: [{ price: plan.stripePriceId, quantity: seats }],
      success_url: `${opts.appUrl}/teams/manage?checkout=success`,
      cancel_url: `${opts.appUrl}/teams/manage?checkout=cancelled`,
      subscription_data: { metadata },
      metadata,
    });

  let customerId = team.stripeCustomerId;
  if (!customerId) {
    const customer = await getStripe().customers.create({
      name: team.name,
      metadata: { teamId: team.id },
    });
    customerId = customer.id;
    await db
      .update(teams)
      .set({ stripeCustomerId: customerId, updatedAt: new Date() })
      .where(eq(teams.id, team.id));
  }

  let checkout;
  try {
    checkout = await create(customerId);
  } catch (err) {
    // Un client hérité d'un autre compte Stripe (test → live) n'existe plus.
    if (!isStripeCustomerMissing(err)) throw err;
    const customer = await getStripe().customers.create({
      name: team.name,
      metadata: { teamId: team.id },
    });
    await db
      .update(teams)
      .set({ stripeCustomerId: customer.id, updatedAt: new Date() })
      .where(eq(teams.id, team.id));
    checkout = await create(customer.id);
  }
  return { url: checkout.url };
}

/**
 * Recale la quantité facturée sur le nombre réel de membres.
 *
 * Appelée après chaque arrivée ou départ. Silencieuse et sans effet quand
 * l'équipe n'a pas d'abonnement Stripe réel : un échec de facturation ne doit
 * jamais empêcher quelqu'un de rejoindre ou de quitter une équipe — la
 * quantité se recalera au prochain passage, et `team_members` fait foi.
 */
export async function syncTeamSubscriptionQuantity(teamId: string): Promise<void> {
  const seats = await syncTeamSeats(teamId);
  const [team] = await db
    .select({ subId: teams.stripeSubscriptionId })
    .from(teams)
    .where(eq(teams.id, teamId))
    .limit(1);
  const subId = team?.subId;
  if (!subId || isDevTeamSubscription(subId) || isDevMode()) return;

  try {
    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(subId);
    const item = sub.items?.data?.[0];
    if (!item || item.quantity === seats) return;
    await stripe.subscriptions.update(subId, {
      items: [{ id: item.id, quantity: seats }],
      // Le changement de siège se règle sur la facture suivante, au prorata
      // du temps restant : ni double facturation, ni siège offert.
      proration_behavior: "create_prorations",
    });
  } catch (err) {
    console.error(`Ajustement des sièges impossible pour l'équipe ${teamId}:`, err);
  }
}

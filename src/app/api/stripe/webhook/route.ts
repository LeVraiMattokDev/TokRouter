import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { plans, subscriptions, apiKeys, teams } from "@/db/schema";
import { grantCredits } from "@/lib/credits";
import { grantTeamCredits } from "@/lib/teams";
import { isDevMode } from "@/lib/dev-mode";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

/** current_period_end vit sur l'abonnement (anciennes versions d'API) ou sur
 *  ses items (versions récentes). */
function periodEnd(sub: Stripe.Subscription): Date | null {
  const legacy = (sub as unknown as { current_period_end?: number })
    .current_period_end;
  const ts = legacy ?? sub.items?.data?.[0]?.current_period_end;
  return ts ? new Date(ts * 1000) : null;
}

/**
 * Abonnement d'équipe : l'état vit sur `teams`, pas sur `subscriptions`, et
 * la quantité de l'abonnement est le nombre de sièges facturés. On la recopie
 * dans `teams.seats` pour que l'écran affiche ce qui est réellement facturé,
 * même si un siège a été ajusté depuis le tableau de bord Stripe.
 */
async function upsertTeamSubscription(sub: Stripe.Subscription, teamId: string) {
  const seats = sub.items?.data?.[0]?.quantity ?? undefined;
  await db
    .update(teams)
    .set({
      planId: sub.metadata?.planId || null,
      stripeSubscriptionId: sub.id,
      status: sub.status,
      currentPeriodEnd: periodEnd(sub),
      cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
      ...(seats ? { seats } : {}),
      updatedAt: new Date(),
    })
    .where(eq(teams.id, teamId));
}

async function upsertSubscription(sub: Stripe.Subscription) {
  const teamId = sub.metadata?.teamId;
  if (teamId) {
    await upsertTeamSubscription(sub, teamId);
    return;
  }

  const userId = sub.metadata?.userId;
  const planId = sub.metadata?.planId;
  if (!userId) {
    console.warn(`Webhook: subscription ${sub.id} sans metadata.userId`);
    return;
  }
  await db
    .insert(subscriptions)
    .values({
      userId,
      planId: planId || null,
      stripeSubscriptionId: sub.id,
      status: sub.status,
      currentPeriodEnd: periodEnd(sub),
      cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
    })
    .onConflictDoUpdate({
      target: subscriptions.stripeSubscriptionId,
      set: {
        status: sub.status,
        currentPeriodEnd: periodEnd(sub),
        cancelAtPeriodEnd: sub.cancel_at_period_end ?? false,
        updatedAt: new Date(),
      },
    });

  // Delete all API keys if subscription status is no longer active
  if (sub.status !== "active" && sub.status !== "trialing") {
    await db.delete(apiKeys).where(eq(apiKeys.userId, userId));
  }
}

/** L'id d'abonnement d'une facture selon la version d'API Stripe. */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const legacy = (invoice as unknown as { subscription?: string | { id: string } })
    .subscription;
  if (typeof legacy === "string") return legacy;
  if (legacy?.id) return legacy.id;
  const parent = (
    invoice as unknown as {
      parent?: { subscription_details?: { subscription?: string | { id: string } } };
    }
  ).parent;
  const fromParent = parent?.subscription_details?.subscription;
  if (typeof fromParent === "string") return fromParent;
  return fromParent?.id ?? null;
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  // Ignorer les factures de proration (changement de plan en cours de mois)
  // Les crédits de montée sont accordés directement par /api/stripe/change-plan
  const billingReason = (invoice as { billing_reason?: string }).billing_reason;
  if (billingReason === "subscription_update") return;

  const subId = invoiceSubscriptionId(invoice);
  if (!subId) return;

  const sub = await getStripe().subscriptions.retrieve(subId);
  await upsertSubscription(sub);

  const teamId = sub.metadata?.teamId;
  const userId = sub.metadata?.userId;
  const planId = sub.metadata?.planId;
  if (!planId || (!userId && !teamId)) return;

  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, planId))
    .limit(1);
  if (!plan) return;

  if (teamId) {
    // Offre d'équipe : `creditsPerMonth` s'entend par siège, la cagnotte
    // reçoit donc le produit par la quantité réellement facturée — celle de
    // la facture, pas celle que nous croyons connaître.
    const seats = sub.items?.data?.[0]?.quantity ?? 1;
    const [owner] = await db
      .select({ ownerId: teams.ownerId })
      .from(teams)
      .where(eq(teams.id, teamId))
      .limit(1);
    if (!owner) return;
    await grantTeamCredits({
      teamId,
      actorId: owner.ownerId,
      amount: Number(plan.creditsPerMonth) * seats,
      description: `Crédits mensuels — ${plan.name}, ${seats} siège(s)`,
      ref: `invoice:${invoice.id}`,
    });
    return;
  }

  // Idempotent grâce à ref = id de facture
  await grantCredits({
    userId: userId!,
    amount: Number(plan.creditsPerMonth),
    description: `Crédits mensuels — plan ${plan.name}`,
    ref: `invoice:${invoice.id}`,
  });
}

/**
 * Crédite une recharge à la carte, personnelle ou d'équipe.
 *
 * Le contrôle de `payment_status` n'est pas une précaution de confort :
 * `checkout.session.completed` marque la fin du tunnel de paiement, pas
 * l'encaissement. Pour tout moyen de paiement différé — prélèvement SEPA,
 * Bacs, boleto, OXXO — Stripe émet cet événement avec `payment_status:
 * "unpaid"` et ne confirme le paiement que plus tard, par
 * `checkout.session.async_payment_succeeded` (ou l'abandonne par
 * `async_payment_failed`). Créditer dès `completed` livrait donc les crédits
 * avant l'argent, sans reprise si le prélèvement échouait. Aucun
 * `payment_method_types` n'étant fixé à la création de la session, ce sont les
 * réglages du compte Stripe qui décident des moyens proposés : le code ne peut
 * pas supposer que seule la carte est possible.
 *
 * `no_payment_required` couvre la session à zéro (coupon de 100 %), qui est
 * bien acquittée.
 *
 * Les deux événements passent ici, et l'idempotence tient au `ref` unique bâti
 * sur l'id de session : le second passage n'accorde rien de plus.
 */
async function grantCheckoutTopup(cs: Stripe.Checkout.Session) {
  if (cs.mode !== "payment") return;
  if (cs.payment_status !== "paid" && cs.payment_status !== "no_payment_required") {
    console.info(
      `Checkout ${cs.id} non encaissé (payment_status=${cs.payment_status}) : crédits différés jusqu'à confirmation.`,
    );
    return;
  }

  const userId = cs.metadata?.userId;
  if (!userId) return;

  // Recharge d'équipe : la cagnotte commune, pas le solde de la personne qui a
  // payé. Les deux métadonnées sont distinctes précisément pour que ce choix ne
  // repose pas sur une devinette.
  const teamCredits = Number(cs.metadata?.teamTopupCredits);
  const topupTeamId = cs.metadata?.teamId;
  if (topupTeamId && teamCredits > 0) {
    await grantTeamCredits({
      teamId: topupTeamId,
      actorId: userId,
      amount: teamCredits,
      description: `Recharge de ${teamCredits.toFixed(2)} crédits`,
      ref: `team-topup:${cs.id}`,
    });
    return;
  }

  const credits = Number(cs.metadata?.topupCredits);
  if (credits > 0) {
    await grantCredits({
      userId,
      amount: credits,
      description: `Recharge de ${credits.toFixed(2)} crédits`,
      ref: `topup:${cs.id}`,
    });
  }
}

export async function POST(req: NextRequest) {
  if (isDevMode()) {
    return NextResponse.json(
      { error: "Stripe désactivé (mode dev)" },
      { status: 503 },
    );
  }

  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "signature manquante" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return NextResponse.json({ error: "signature invalide" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await upsertSubscription(event.data.object as Stripe.Subscription);
        break;
      case "invoice.paid":
        await handleInvoicePaid(event.data.object as Stripe.Invoice);
        break;
      // `completed` signale la fin du tunnel Checkout, pas l'encaissement.
      // `async_payment_succeeded` est l'événement qui arrive plus tard pour les
      // moyens de paiement différés — voir `grantCheckoutTopup`.
      case "checkout.session.async_payment_succeeded":
      case "checkout.session.completed": {
        const cs = event.data.object as Stripe.Checkout.Session;
        await grantCheckoutTopup(cs);

        // Migration d'un abonnement local (dev ou attribué par un admin) : le
        // nouvel abonnement Stripe est créé et facturé, on désactive seulement
        // l'ancien record local après Checkout réussi.
        const localSubscriptionId =
          cs.metadata?.replaceSubscriptionId ??
          cs.metadata?.replaceDevSubscriptionId;
        if (cs.mode === "subscription" && localSubscriptionId) {
          await db
            .update(subscriptions)
            .set({ status: "canceled", cancelAtPeriodEnd: true, updatedAt: new Date() })
            .where(eq(subscriptions.id, localSubscriptionId));
        }
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error(`Webhook ${event.type} en erreur:`, err);
    return NextResponse.json({ error: "traitement échoué" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

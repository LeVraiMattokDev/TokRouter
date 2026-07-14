import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { plans, subscriptions, apiKeys } from "@/db/schema";
import { grantCredits } from "@/lib/credits";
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

async function upsertSubscription(sub: Stripe.Subscription) {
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

  const userId = sub.metadata?.userId;
  const planId = sub.metadata?.planId;
  if (!userId || !planId) return;

  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, planId))
    .limit(1);
  if (!plan) return;

  // Idempotent grâce à ref = id de facture
  await grantCredits({
    userId,
    amount: Number(plan.creditsPerMonth),
    description: `Crédits mensuels — plan ${plan.name}`,
    ref: `invoice:${invoice.id}`,
  });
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
      case "checkout.session.completed": {
        // Recharge de crédits à la carte (paiement unique)
        const cs = event.data.object as Stripe.Checkout.Session;
        const credits = Number(cs.metadata?.topupCredits);
        const userId = cs.metadata?.userId;
        if (cs.mode === "payment" && userId && credits > 0) {
          await grantCredits({
            userId,
            amount: credits,
            description: `Recharge de ${credits.toFixed(2)} crédits`,
            ref: `topup:${cs.id}`,
          });
        }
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

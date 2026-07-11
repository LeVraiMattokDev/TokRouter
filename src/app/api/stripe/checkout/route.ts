import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans, subscriptions } from "@/db/schema";
import { grantCredits } from "@/lib/credits";
import { isDevMode } from "@/lib/dev-mode";
import { getSession } from "@/lib/session";
import { getOrCreateStripeCustomer, getStripe } from "@/lib/stripe";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { planId } = (await req.json()) as { planId?: string };
  if (!planId) {
    return NextResponse.json({ error: "planId requis" }, { status: 400 });
  }

  const [plan] = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.active, true)))
    .limit(1);
  if (!plan) {
    return NextResponse.json({ error: "plan introuvable" }, { status: 404 });
  }

  // Mode dev : paiement simulé — abonnement actif 30 jours + crédits immédiats
  if (isDevMode()) {
    const subId = `dev_${randomUUID()}`;
    await db.insert(subscriptions).values({
      userId: session.user.id,
      planId: plan.id,
      stripeSubscriptionId: subId,
      status: "active",
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000),
    });
    await grantCredits({
      userId: session.user.id,
      amount: Number(plan.creditsPerMonth),
      description: `Crédits mensuels — plan ${plan.name} (mode dev)`,
      ref: `dev:${subId}`,
    });
    return NextResponse.json({ url: "/chat?checkout=success" });
  }

  try {
    const customerId = await getOrCreateStripeCustomer(session.user.id);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const checkout = await getStripe().checkout.sessions.create({
      customer: customerId,
      mode: "subscription",
      line_items: [{ price: plan.stripePriceId, quantity: 1 }],
      success_url: `${appUrl}/chat?checkout=success`,
      cancel_url: `${appUrl}/subscribe?checkout=cancelled`,
      subscription_data: {
        metadata: { userId: session.user.id, planId: plan.id },
      },
      metadata: { userId: session.user.id, planId: plan.id },
    });

    return NextResponse.json({ url: checkout.url });
  } catch (err) {
    console.error("Erreur création session Stripe Checkout:", err);
    const message = err instanceof Error ? err.message : "Erreur Stripe inconnue";
    return NextResponse.json(
      { error: `Impossible de créer la session de paiement : ${message}` },
      { status: 500 },
    );
  }
}

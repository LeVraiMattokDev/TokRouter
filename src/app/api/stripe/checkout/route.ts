import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { plans, subscriptions } from "@/db/schema";
import { grantCredits } from "@/lib/credits";
import { isDevMode } from "@/lib/dev-mode";
import { getSession } from "@/lib/session";
import {
  getOrCreateStripeCustomer,
  getStripe,
  isStripeCustomerMissing,
  isAdminForcedSubscription,
  recreateStripeCustomer,
} from "@/lib/stripe";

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
  // Une offre d'équipe se tarifie par siège : souscrite ici, elle facturerait
  // un tarif d'équipe à une personne seule et lui créditerait un forfait prévu
  // pour plusieurs. Le `planId` vient du client, ce contrôle est donc la seule
  // barrière — l'absence de l'offre dans la page ne prouve rien.
  if (plan.kind !== "individual") {
    return NextResponse.json(
      { error: "Cette offre est réservée aux équipes." },
      { status: 400 },
    );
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
    // Un plan accordé manuellement n'est pas un achat. Si l'utilisateur passe
    // ensuite par Checkout, le webhook remplacera cet enregistrement local par
    // le véritable abonnement Stripe, afin de ne jamais conserver deux plans.
    const [localSubscription] = await db
      .select({ id: subscriptions.id, stripeSubscriptionId: subscriptions.stripeSubscriptionId })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.userId, session.user.id),
          or(eq(subscriptions.status, "active"), eq(subscriptions.status, "trialing")),
          or(
            isNull(subscriptions.currentPeriodEnd),
            gt(subscriptions.currentPeriodEnd, new Date()),
          ),
        ),
      )
      .limit(1);
    const metadata: Record<string, string> = {
      userId: session.user.id,
      planId: plan.id,
    };
    if (
      localSubscription &&
      (localSubscription.stripeSubscriptionId.startsWith("dev_") ||
        isAdminForcedSubscription(localSubscription.stripeSubscriptionId))
    ) {
      metadata.replaceSubscriptionId = localSubscription.id;
    }

    const createCheckout = (customer: string) =>
      getStripe().checkout.sessions.create({
        customer,
        mode: "subscription",
        line_items: [{ price: plan.stripePriceId, quantity: 1 }],
        success_url: `${appUrl}/chat?checkout=success`,
        cancel_url: `${appUrl}/pricing?checkout=cancelled`,
        subscription_data: {
          metadata,
        },
        metadata,
      });

    let checkout;
    try {
      checkout = await createCheckout(customerId);
    } catch (err) {
      // Une ancienne base peut référencer un client issu de Stripe test ou
      // d'un autre compte Stripe. On le remplace et on rejoue une seule fois.
      if (!isStripeCustomerMissing(err)) throw err;
      checkout = await createCheckout(
        await recreateStripeCustomer(session.user.id),
      );
    }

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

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
  isAdminForcedSubscription,
  isStripeCustomerMissing,
  recreateStripeCustomer,
} from "@/lib/stripe";

/**
 * POST /api/stripe/change-plan
 * Body: { planId: string }
 *
 * Monte ou descend d'abonnement :
 * - Montée  : prorata du mois en cours (l'utilisateur ne paie que la différence
 *             pour les jours restants).
 * - Descente : changement immédiat sans remboursement.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

  const { planId } = (await req.json()) as { planId?: string };
  if (!planId) {
    return NextResponse.json({ error: "planId requis" }, { status: 400 });
  }

  // Vérifier que le nouveau plan existe
  const [newPlan] = await db
    .select()
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.active, true)))
    .limit(1);
  if (!newPlan) {
    return NextResponse.json({ error: "plan introuvable" }, { status: 404 });
  }
  // Même barrière que sur le checkout : une offre d'équipe est tarifée par
  // siège et ne peut pas devenir un abonnement personnel.
  if (newPlan.kind !== "individual") {
    return NextResponse.json(
      { error: "Cette offre est réservée aux équipes." },
      { status: 400 },
    );
  }

  // Trouver l'abonnement actif de l'utilisateur
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        or(
          eq(subscriptions.status, "active"),
          eq(subscriptions.status, "trialing"),
        ),
        or(
          isNull(subscriptions.currentPeriodEnd),
          gt(subscriptions.currentPeriodEnd, new Date()),
        ),
      ),
    )
    .limit(1);
  if (!sub) {
    return NextResponse.json(
      { error: "Aucun abonnement actif." },
      { status: 400 },
    );
  }

  // Même plan ? Rien à faire, sauf si l'abonnement est annulé et doit être réactivé
  if (sub.planId === planId && !sub.cancelAtPeriodEnd) {
    return NextResponse.json({ ok: true, same: true });
  }

  // Les abonnements simulés et ceux accordés manuellement par un admin n'ont
  // aucune contrepartie Stripe. En production, un changement d'offre doit donc
  // obligatoirement passer par Checkout : modifier uniquement la base locale
  // revenait à offrir la montée et ses crédits gratuitement.
  if (
    (sub.stripeSubscriptionId.startsWith("dev_") ||
      isAdminForcedSubscription(sub.stripeSubscriptionId)) &&
    !isDevMode()
  ) {
    try {
      const customerId = await getOrCreateStripeCustomer(userId);
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const createCheckout = (customer: string) =>
        getStripe().checkout.sessions.create({
          customer,
          mode: "subscription",
          line_items: [{ price: newPlan.stripePriceId, quantity: 1 }],
          success_url: `${appUrl}/chat?checkout=success`,
          cancel_url: `${appUrl}/pricing?checkout=cancelled`,
          subscription_data: {
            metadata: {
              userId,
              planId: newPlan.id,
              replaceSubscriptionId: sub.id,
            },
          },
          metadata: {
            userId,
            planId: newPlan.id,
            replaceSubscriptionId: sub.id,
          },
        });

      let checkout;
      try {
        checkout = await createCheckout(customerId);
      } catch (err) {
        if (!isStripeCustomerMissing(err)) throw err;
        checkout = await createCheckout(await recreateStripeCustomer(userId));
      }
      if (!checkout.url) throw new Error("URL Stripe Checkout manquante");
      return NextResponse.json({ ok: true, url: checkout.url, migration: true });
    } catch (err) {
      console.error("Erreur migration abonnement local vers Stripe:", err);
      return NextResponse.json(
        { error: "Impossible d'ouvrir le paiement Stripe pour cet abonnement." },
        { status: 500 },
      );
    }
  }

  // Récupérer l'ancien plan
  const oldPlan = sub.planId
    ? (await db.select().from(plans).where(eq(plans.id, sub.planId)).limit(1))[0] ?? null
    : null;

  const newCredits = Number(newPlan.creditsPerMonth);
  const oldCredits = oldPlan ? Number(oldPlan.creditsPerMonth) : 0;
  // La montée est déterminée par le prix, pas par le nombre de crédits : deux
  // plans peuvent proposer des crédits différents au même tarif.
  const isUpgrade = !oldPlan || newPlan.priceCents > oldPlan.priceCents;

  // --- Mode dev uniquement : mise à jour locale simulée. En production,
  // les abonnements admin_forced_* sont gérés par la migration Checkout ci-dessus.
  if (isDevMode()) {
    await db
      .update(subscriptions)
      .set({ planId: newPlan.id, cancelAtPeriodEnd: false, updatedAt: new Date() })
      .where(eq(subscriptions.id, sub.id));

    if (isUpgrade) {
      // Prorata : diff de crédits × (jours restants / total période)
      const now = new Date();
      const end = sub.currentPeriodEnd ?? new Date(Date.now() + 30 * 24 * 3600 * 1000);
      const totalDays = Math.max(
        1,
        (end.getTime() - (end.getTime() - 30 * 24 * 3600 * 1000)) /
          (24 * 3600 * 1000),
      );
      const remainingDays = Math.max(
        0,
        Math.min(totalDays, (end.getTime() - now.getTime()) / (24 * 3600 * 1000)),
      );
      const prorated = (newCredits - oldCredits) * (remainingDays / totalDays);
      if (prorated > 0) {
        const ref = `dev_change:${sub.id}:${newPlan.id}:${Date.now()}`;
        await grantCredits({
          userId,
          amount: prorated,
          description: `Prorata montée → ${newPlan.name} (${prorated.toFixed(2)} crédits)`,
          ref,
        });
      }
    }
    return NextResponse.json({ ok: true, upgraded: isUpgrade });
  }

  // --- Production : Stripe ---------------------------------------------------
  try {
    const stripe = getStripe();
    const stripeSub = await stripe.subscriptions.retrieve(
      sub.stripeSubscriptionId,
    );
    const itemId = stripeSub.items.data[0]?.id;
    if (!itemId) {
      return NextResponse.json(
        { error: "Abonnement Stripe invalide (aucun item)." },
        { status: 500 },
      );
    }

    // `create_prorations` reportait la différence au prochain renouvellement
    // tout en accordant les crédits immédiatement. `always_invoice` facture la
    // différence maintenant ; `error_if_incomplete` annule l'opération si le
    // paiement échoue ou demande une action qui n'est pas encore terminée.
    const updated = await stripe.subscriptions.update(sub.stripeSubscriptionId, {
      items: [{ id: itemId, price: newPlan.stripePriceId }],
      proration_behavior: isUpgrade ? "always_invoice" : "none",
      payment_behavior: isUpgrade ? "error_if_incomplete" : "allow_incomplete",
      metadata: { userId, planId: newPlan.id },
      cancel_at_period_end: false,
    });

    // Met à jour le planId local (le webhook fera le reste)
    await db
      .update(subscriptions)
      .set({ planId: newPlan.id, cancelAtPeriodEnd: false, updatedAt: new Date() })
      .where(eq(subscriptions.id, sub.id));

    // La mise à jour Stripe ci-dessus n'arrive ici qu'après le paiement réussi
    // de la facture de prorata. Le webhook ignore cette facture pour éviter un
    // double crédit ; on accorde donc ici uniquement les crédits correspondants.
    if (isUpgrade && sub.currentPeriodEnd) {
      const now = new Date();
      const end = sub.currentPeriodEnd;
      const totalDays = Math.max(
        1,
        (end.getTime() - (end.getTime() - 30 * 24 * 3600 * 1000)) /
          (24 * 3600 * 1000),
      );
      const remainingDays = Math.max(
        0,
        Math.min(totalDays, (end.getTime() - now.getTime()) / (24 * 3600 * 1000)),
      );
      const prorated = (newCredits - oldCredits) * (remainingDays / totalDays);
      if (prorated > 0) {
        // `ref` doit identifier **l'événement facturé**, jamais l'instant de
        // l'appel. La version précédente y intercalait
        // `Math.floor(Date.now() / 1000)` : la clé changeait à chaque seconde,
        // la contrainte d'unicité sur `credit_transactions.ref` ne pouvait donc
        // jamais jouer, et deux appels rapprochés — double-clic, reprise après
        // un délai d'attente, aller-retour entre deux offres — accordaient le
        // prorata autant de fois qu'ils étaient émis, pour un seul débit Stripe.
        //
        // La facture créée par `always_invoice` est la bonne ancre : une par
        // prorata réellement facturé. À défaut, on retombe sur une clé stable
        // pour la période en cours, ce qui suffit à rendre un second appel
        // inopérant — c'est la propriété qui compte.
        const invoiceId =
          typeof updated.latest_invoice === "string"
            ? updated.latest_invoice
            : updated.latest_invoice?.id;
        const ref = invoiceId
          ? `change:${invoiceId}`
          : `change:${sub.stripeSubscriptionId}:${newPlan.id}:${end.getTime()}`;
        await grantCredits({
          userId,
          amount: prorated,
          description: `Prorata montée → ${newPlan.name} (${prorated.toFixed(2)} crédits)`,
          ref,
        });
      }
    }

    return NextResponse.json({ ok: true, upgraded: isUpgrade });
  } catch (err) {
    console.error("Erreur changement de plan Stripe:", err);
    return NextResponse.json(
      { error: "Échec du changement de plan Stripe." },
      { status: 500 },
    );
  }
}

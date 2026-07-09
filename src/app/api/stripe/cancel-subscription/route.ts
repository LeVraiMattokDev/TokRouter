import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { apiKeys, subscriptions } from "@/db/schema";
import { confiscateCredits } from "@/lib/credits";
import { isDevMode } from "@/lib/dev-mode";
import { getSession } from "@/lib/session";
import { getStripe, isAdminForcedSubscription } from "@/lib/stripe";

/**
 * POST /api/stripe/cancel-subscription
 * Annule l'abonnement immédiatement (pas d'attente de fin de période) : le
 * solde de crédits est confisqué, les clés API sont révoquées, et
 * l'utilisateur repasse aussitôt sur le forfait gratuit — libre de
 * souscrire à nouveau à n'importe quel forfait tout de suite.
 */
export async function POST(_req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const userId = session.user.id;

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

  // Mode dev, ou abonnement accordé manuellement par un admin (pas de contrepartie
  // Stripe réelle à annuler) : mise à jour locale uniquement.
  if (isDevMode() || isAdminForcedSubscription(sub.stripeSubscriptionId)) {
    await db
      .update(subscriptions)
      .set({
        status: "canceled",
        cancelAtPeriodEnd: true,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, sub.id));
    await confiscateCredits({ userId });
    await db.delete(apiKeys).where(eq(apiKeys.userId, userId));
    return NextResponse.json({ ok: true });
  }

  // Production : Stripe — annulation immédiate (pas cancel_at_period_end), pour
  // que l'utilisateur retombe tout de suite sur le forfait gratuit et puisse
  // resouscrire à n'importe quel forfait sans attendre.
  try {
    await getStripe().subscriptions.cancel(sub.stripeSubscriptionId);
    await db
      .update(subscriptions)
      .set({
        status: "canceled",
        cancelAtPeriodEnd: true,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, sub.id));
    await confiscateCredits({ userId });
    await db.delete(apiKeys).where(eq(apiKeys.userId, userId));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erreur annulation Stripe:", err);
    return NextResponse.json(
      { error: "Échec de l'annulation." },
      { status: 500 },
    );
  }
}

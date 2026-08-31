import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { teams } from "@/db/schema";
import { isDevMode } from "@/lib/dev-mode";
import { TOPUP_MAX_EUROS, TOPUP_MIN_EUROS } from "@/lib/pricing";
import { getSession } from "@/lib/session";
import { getTopupCentsPerCredit } from "@/lib/settings";
import { getStripe } from "@/lib/stripe";
import { getTeamMembership, grantTeamCredits, teamCan } from "@/lib/teams";

/**
 * Recharge de la cagnotte d'une équipe.
 *
 * Distincte de `/api/stripe/topup`, qui crédite un solde personnel : une
 * requête ne peut pas alimenter les deux, et l'équipe est payée par son
 * propriétaire, pas par le membre qui consomme. Réservée à qui gère la
 * facturation — un membre qui pourrait recharger engagerait la carte de
 * quelqu'un d'autre.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const membership = await getTeamMembership(session.user.id);
  if (!membership) {
    return NextResponse.json({ error: "Aucune équipe." }, { status: 403 });
  }
  if (!teamCan.manageBilling(membership.role)) {
    return NextResponse.json(
      { error: "Seul le propriétaire de l'équipe peut la recharger." },
      { status: 403 },
    );
  }

  const { amountEuros } = (await req.json()) as { amountEuros?: number };
  if (
    typeof amountEuros !== "number" ||
    !Number.isFinite(amountEuros) ||
    amountEuros < TOPUP_MIN_EUROS ||
    amountEuros > TOPUP_MAX_EUROS
  ) {
    return NextResponse.json(
      { error: `Montant entre ${TOPUP_MIN_EUROS} et ${TOPUP_MAX_EUROS} €.` },
      { status: 400 },
    );
  }

  const centsPerCredit = await getTopupCentsPerCredit();
  const amountCents = Math.round(amountEuros * 100);
  const credits = amountCents / centsPerCredit;

  if (isDevMode()) {
    await grantTeamCredits({
      teamId: membership.teamId,
      actorId: session.user.id,
      amount: credits,
      description: `Recharge ${amountEuros.toFixed(2)} € (mode dev)`,
      ref: `dev-team-topup:${randomUUID()}`,
    });
    return NextResponse.json({ url: null, credited: credits });
  }

  try {
    const [team] = await db
      .select({ customerId: teams.stripeCustomerId, name: teams.name })
      .from(teams)
      .where(eq(teams.id, membership.teamId))
      .limit(1);

    const stripe = getStripe();
    let customerId = team?.customerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        name: team?.name ?? "Équipe",
        metadata: { teamId: membership.teamId },
      });
      customerId = customer.id;
      await db
        .update(teams)
        .set({ stripeCustomerId: customerId, updatedAt: new Date() })
        .where(eq(teams.id, membership.teamId));
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const checkout = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "eur",
            unit_amount: amountCents,
            product_data: {
              name: `TokRouter — Recharge équipe de ${credits.toFixed(2)} crédits`,
            },
          },
          quantity: 1,
        },
      ],
      success_url: `${appUrl}/teams/manage?topup=success`,
      cancel_url: `${appUrl}/teams/manage?topup=cancelled`,
      // `teamTopupCredits` et non `topupCredits` : le webhook doit distinguer
      // une recharge d'équipe d'une recharge personnelle, sinon il créditerait
      // le solde du propriétaire au lieu de la cagnotte commune.
      metadata: {
        teamId: membership.teamId,
        userId: session.user.id,
        teamTopupCredits: credits.toFixed(8),
      },
    });

    return NextResponse.json({ url: checkout.url });
  } catch (err) {
    console.error("Erreur création session Stripe (recharge équipe):", err);
    const message = err instanceof Error ? err.message : "Erreur Stripe inconnue";
    return NextResponse.json(
      { error: `Impossible de créer la session de paiement : ${message}` },
      { status: 500 },
    );
  }
}

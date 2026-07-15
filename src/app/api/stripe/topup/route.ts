import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { grantCredits } from "@/lib/credits";
import { isDevMode } from "@/lib/dev-mode";
import { TOPUP_MAX_EUROS, TOPUP_MIN_EUROS } from "@/lib/pricing";
import { getSession } from "@/lib/session";
import { getTopupCentsPerCredit } from "@/lib/settings";
import { getOrCreateStripeCustomer, getStripe } from "@/lib/stripe";

const MIN_EUROS = TOPUP_MIN_EUROS;
const MAX_EUROS = TOPUP_MAX_EUROS;

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { hasActiveSubscription } = await import("@/lib/session");
  const isSubscribed = await hasActiveSubscription(session.user.id);
  if (!isSubscribed) {
    return NextResponse.json(
      { error: "Vous devez être abonné pour acheter des crédits." },
      { status: 403 },
    );
  }

  const { amountEuros } = (await req.json()) as { amountEuros?: number };
  if (
    typeof amountEuros !== "number" ||
    !Number.isFinite(amountEuros) ||
    amountEuros < MIN_EUROS ||
    amountEuros > MAX_EUROS
  ) {
    return NextResponse.json(
      { error: `montant entre ${MIN_EUROS} et ${MAX_EUROS} €` },
      { status: 400 },
    );
  }

  const centsPerCredit = await getTopupCentsPerCredit();
  const amountCents = Math.round(amountEuros * 100);
  const credits = amountCents / centsPerCredit;

  // Mode dev : crédits accordés immédiatement, sans paiement
  if (isDevMode()) {
    await grantCredits({
      userId: session.user.id,
      amount: credits,
      description: `Recharge ${amountEuros.toFixed(2)} € (mode dev)`,
      ref: `topup-dev:${randomUUID()}`,
    });
    return NextResponse.json({ url: "/settings?topup=success" });
  }

  try {
    const customerId = await getOrCreateStripeCustomer(session.user.id);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const checkout = await getStripe().checkout.sessions.create({
      customer: customerId,
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "eur",
            unit_amount: amountCents,
            product_data: {
              name: `TokRouter — Recharge de ${credits.toFixed(2)} crédits`,
            },
          },
          quantity: 1,
        },
      ],
      success_url: `${appUrl}/settings?topup=success`,
      cancel_url: `${appUrl}/settings?topup=cancelled`,
      metadata: {
        userId: session.user.id,
        topupCredits: credits.toFixed(8),
      },
    });

    return NextResponse.json({ url: checkout.url });
  } catch (err) {
    console.error("Erreur création session Stripe Checkout (topup):", err);
    const message = err instanceof Error ? err.message : "Erreur Stripe inconnue";
    return NextResponse.json(
      { error: `Impossible de créer la session de paiement : ${message}` },
      { status: 500 },
    );
  }
}

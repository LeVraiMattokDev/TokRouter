import { NextResponse } from "next/server";
import { isDevMode } from "@/lib/dev-mode";
import { getSession } from "@/lib/session";
import { getOrCreateStripeCustomer, getStripe } from "@/lib/stripe";

export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (isDevMode()) {
    return NextResponse.json(
      { error: "Portail Stripe indisponible en mode dev" },
      { status: 503 },
    );
  }

  const customerId = await getOrCreateStripeCustomer(session.user.id);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const portal = await getStripe().billingPortal.sessions.create({
    customer: customerId,
    return_url: `${appUrl}/settings`,
  });

  return NextResponse.json({ url: portal.url });
}

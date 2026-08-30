/**
 * Répare les plans dont le produit/prix Stripe n'existe plus sous la clé
 * Stripe actuellement configurée (ex : plans créés sous une clé test, puis
 * bascule vers une clé live). Recrée un produit + prix Stripe pour chaque
 * plan cassé et met à jour la ligne en base.
 *
 * Usage : npx tsx scripts/fix-plan-stripe-ids.ts
 */
export {}; // module, et non script en portée globale : `main` serait sinon en
           // collision avec celui des autres scripts.

process.loadEnvFile(".env");

async function main() {
  const { eq } = await import("drizzle-orm");
  const { db } = await import("../src/db");
  const { plans } = await import("../src/db/schema");
  const { getStripe, isStripeResourceMissing } = await import("../src/lib/stripe");
  const { isDevMode } = await import("../src/lib/dev-mode");

  if (isDevMode()) {
    console.log("DEV_MODE actif (ou pas de clé Stripe) — rien à réparer.");
    return;
  }

  const allPlans = await db.select().from(plans);
  if (allPlans.length === 0) {
    console.log("Aucun plan en base.");
    return;
  }

  for (const plan of allPlans) {
    let productId = plan.stripeProductId;

    let productMissing = false;
    try {
      await getStripe().products.retrieve(productId);
    } catch (err) {
      if (!isStripeResourceMissing(err)) throw err;
      productMissing = true;
    }

    if (productMissing) {
      console.log(`FIX  ${plan.name} (${plan.id}) — produit manquant, recréation…`);
      const product = await getStripe().products.create({
        name: `TokRouter — ${plan.name}`,
        description: plan.description ?? undefined,
      });
      productId = product.id;
    }

    let priceValid = false;
    if (!productMissing) {
      try {
        const price = await getStripe().prices.retrieve(plan.stripePriceId);
        priceValid = price.active && price.product === productId;
      } catch (err) {
        if (!isStripeResourceMissing(err)) throw err;
      }
    }

    if (priceValid) {
      console.log(`OK   ${plan.name} (${plan.id}) — produit et prix Stripe valides`);
      continue;
    }

    if (!productMissing) {
      console.log(`FIX  ${plan.name} (${plan.id}) — prix manquant/invalide, recréation…`);
    }
    const price = await getStripe().prices.create({
      product: productId,
      unit_amount: plan.priceCents,
      currency: plan.currency,
      recurring: { interval: "month" },
    });
    await db
      .update(plans)
      .set({ stripeProductId: productId, stripePriceId: price.id })
      .where(eq(plans.id, plan.id));
    console.log(`     -> produit ${productId}, nouveau prix ${price.id}`);
  }

  console.log("Terminé.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

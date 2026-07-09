"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  models,
  plans,
  subscriptions,
  user as userTable,
} from "@/db/schema";
import { createApiKey, revokeApiKey, type ApiKeyFormat } from "./api-keys";
import { grantCredits } from "./credits";
import { syncModels } from "./openrouter";
import { isDevMode } from "./dev-mode";
import { getSession, isAdmin, requireUser } from "./session";
import { setSetting } from "./settings";
import { getStripe } from "./stripe";

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("FORBIDDEN");
}

// ---------------------------------------------------------------------------
// Clés API
// ---------------------------------------------------------------------------

export async function createApiKeyAction(
  name: string,
  format: ApiKeyFormat = "openai",
) {
  const user = await requireUser();
  const trimmed = name.trim().slice(0, 60) || "Ma clé";
  const { key } = await createApiKey(user.id, trimmed, format);
  revalidatePath("/settings");
  return { key };
}

export async function revokeApiKeyAction(keyId: string) {
  const user = await requireUser();
  await revokeApiKey(user.id, keyId);
  revalidatePath("/settings");
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

export async function deleteConversationAction(conversationId: string) {
  const user = await requireUser();
  await db
    .delete(conversations)
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(conversations.userId, user.id),
      ),
    );
  revalidatePath("/chat");
}

// ---------------------------------------------------------------------------
// Admin — modèles
// ---------------------------------------------------------------------------

export async function syncModelsAction() {
  await requireAdmin();
  const count = await syncModels();
  revalidatePath("/admin/models");
  return { count };
}

export async function setModelEnabledAction(modelId: string, enabled: boolean) {
  await requireAdmin();
  await db
    .update(models)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(models.id, modelId));
  revalidatePath("/admin/models");
}

function nullablePrice(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error("Prix invalide");
  return n.toFixed(8);
}

export async function updateModelBillingAction(input: {
  modelId: string;
  displayName?: string;
  promptCreditPrice?: string;
  completionCreditPrice?: string;
  chatBaseCredits?: string;
}) {
  await requireAdmin();
  const displayName = input.displayName?.trim().slice(0, 120) || null;
  await db
    .update(models)
    .set({
      displayName,
      promptCreditPrice: nullablePrice(input.promptCreditPrice),
      completionCreditPrice: nullablePrice(input.completionCreditPrice),
      chatBaseCredits: nullablePrice(input.chatBaseCredits),
      updatedAt: new Date(),
    })
    .where(eq(models.id, input.modelId));
  revalidatePath("/admin/models");
  revalidatePath("/chat");
}

// ---------------------------------------------------------------------------
// Admin — paramètres
// ---------------------------------------------------------------------------

export async function setMarginAction(marginPercent: number) {
  await requireAdmin();
  if (!Number.isFinite(marginPercent) || marginPercent < 0) {
    throw new Error("Marge invalide");
  }
  await setSetting("margin_percent", String(marginPercent));
  revalidatePath("/admin/settings");
}

export async function setTopupRateAction(centsPerCredit: number) {
  await requireAdmin();
  if (!Number.isFinite(centsPerCredit) || centsPerCredit <= 0) {
    throw new Error("Taux invalide");
  }
  await setSetting("topup_cents_per_credit", String(Math.round(centsPerCredit)));
  revalidatePath("/admin/settings");
}

export async function setChatBaseCreditsAction(credits: number) {
  await requireAdmin();
  if (!Number.isFinite(credits) || credits < 0) {
    throw new Error("Prix de base invalide");
  }
  await setSetting("chat_base_credits", credits.toFixed(8));
  revalidatePath("/admin/models");
  revalidatePath("/admin/settings");
}

// ---------------------------------------------------------------------------
// Admin — plans (crée aussi le produit + prix Stripe)
// ---------------------------------------------------------------------------

export async function createPlanAction(input: {
  name: string;
  description?: string;
  priceEuros: number;
  creditsPerMonth: number;
}) {
  await requireAdmin();
  const { name, description, priceEuros, creditsPerMonth } = input;
  if (!name.trim() || priceEuros <= 0 || creditsPerMonth <= 0) {
    throw new Error("Plan invalide");
  }

  // Mode dev : pas de produit Stripe, identifiants factices
  let stripeProductId = `dev_product_${Date.now()}`;
  let stripePriceId = `dev_price_${Date.now()}`;
  if (!isDevMode()) {
    const product = await getStripe().products.create({
      name: `TokRouter — ${name.trim()}`,
      description: description?.trim() || undefined,
    });
    const price = await getStripe().prices.create({
      product: product.id,
      unit_amount: Math.round(priceEuros * 100),
      currency: "eur",
      recurring: { interval: "month" },
    });
    stripeProductId = product.id;
    stripePriceId = price.id;
  }

  await db.insert(plans).values({
    name: name.trim(),
    description: description?.trim() || null,
    priceCents: Math.round(priceEuros * 100),
    creditsPerMonth: creditsPerMonth.toFixed(8),
    stripeProductId,
    stripePriceId,
  });
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
}

export async function setPlanActiveAction(planId: string, active: boolean) {
  await requireAdmin();
  await db.update(plans).set({ active }).where(eq(plans.id, planId));
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
}

export async function updatePlanAction(input: {
  planId: string;
  name: string;
  description?: string;
  priceEuros: number;
  creditsPerMonth: number;
  active: boolean;
}) {
  await requireAdmin();
  const name = input.name.trim();
  const description = input.description?.trim() || null;
  if (!name || input.priceEuros <= 0 || input.creditsPerMonth <= 0) {
    throw new Error("Plan invalide");
  }

  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, input.planId))
    .limit(1);
  if (!plan) throw new Error("Plan introuvable");

  const nextPriceCents = Math.round(input.priceEuros * 100);
  let stripePriceId = plan.stripePriceId;

  if (!isDevMode()) {
    await getStripe().products.update(plan.stripeProductId, {
      name: `TokRouter — ${name}`,
      description: description || undefined,
      active: input.active,
    });

    if (nextPriceCents !== plan.priceCents) {
      const price = await getStripe().prices.create({
        product: plan.stripeProductId,
        unit_amount: nextPriceCents,
        currency: plan.currency,
        recurring: { interval: "month" },
      });
      stripePriceId = price.id;
    }
  }

  await db
    .update(plans)
    .set({
      name,
      description,
      priceCents: nextPriceCents,
      creditsPerMonth: input.creditsPerMonth.toFixed(8),
      active: input.active,
      stripePriceId,
    })
    .where(eq(plans.id, input.planId));
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
}

export async function deletePlanAction(planId: string) {
  await requireAdmin();
  const [[plan], [usage]] = await Promise.all([
    db.select().from(plans).where(eq(plans.id, planId)).limit(1),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(subscriptions)
      .where(eq(subscriptions.planId, planId)),
  ]);
  if (!plan) throw new Error("Plan introuvable");
  if (usage.n > 0) {
    throw new Error("Impossible de supprimer un plan avec des abonnements");
  }

  if (!isDevMode()) {
    await getStripe().products.update(plan.stripeProductId, { active: false });
  }

  await db.delete(plans).where(eq(plans.id, planId));
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
}

// ---------------------------------------------------------------------------
// Admin — utilisateurs
// ---------------------------------------------------------------------------

export async function setUserRoleAction(userId: string, role: "user" | "admin") {
  await requireAdmin();
  const session = await getSession();
  if (session?.user.id === userId) throw new Error("Impossible sur soi-même");
  await db.update(userTable).set({ role }).where(eq(userTable.id, userId));
  revalidatePath("/admin/users");
}

export async function adjustCreditsAction(userId: string, amount: number) {
  await requireAdmin();
  if (!Number.isFinite(amount) || amount === 0) throw new Error("Montant invalide");
  await grantCredits({
    userId,
    amount,
    type: "adjustment",
    description: "Ajustement manuel (admin)",
  });
  revalidatePath("/admin/users");
}

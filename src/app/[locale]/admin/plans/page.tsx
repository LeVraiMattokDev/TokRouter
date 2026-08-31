import { asc, sql } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans, subscriptions } from "@/db/schema";
import { PlansManager } from "@/components/admin/plans-manager";

export default async function AdminPlansPage() {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  const allPlans = await db
    .select({
      id: plans.id,
      name: plans.name,
      description: plans.description,
      priceCents: plans.priceCents,
      currency: plans.currency,
      creditsPerMonth: plans.creditsPerMonth,
      active: plans.active,
      kind: plans.kind,
      subscriptionCount: sql<number>`count(${subscriptions.id})::int`,
    })
    .from(plans)
    .leftJoin(subscriptions, sql`${subscriptions.planId} = ${plans.id}`)
    .groupBy(plans.id)
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));

  return (
    <PlansManager
      plans={allPlans.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        priceEuros: (p.priceCents / 100).toFixed(2),
        price: (p.priceCents / 100).toLocaleString(locale, {
          style: "currency",
          currency: p.currency.toUpperCase(),
        }),
        creditsRaw: Number(p.creditsPerMonth).toString(),
        credits: Number(p.creditsPerMonth).toLocaleString(locale),
        active: p.active,
        kind: p.kind === "team" ? ("team" as const) : ("individual" as const),
        hasSubscriptions: p.subscriptionCount > 0,
      }))}
      labels={{
        createPlan: t("createPlan"),
        planName: t("planName"),
        planPrice: t("planPrice"),
        planCredits: t("planCredits"),
        planActive: t("planActive"),
        planKind: t("planKind"),
        kindIndividual: t("planKindIndividual"),
        kindTeam: t("planKindTeam"),
        perSeatSuffix: t("planPerSeatSuffix"),
        perSeatHint: t("planPerSeatHint"),
        save: t("save"),
        delete: t("delete"),
        deleteConfirm: t("deletePlanConfirm"),
        deleteBlocked: t("deletePlanBlocked"),
      }}
    />
  );
}

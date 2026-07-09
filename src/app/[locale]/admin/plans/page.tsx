import { asc } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { PlansManager } from "@/components/admin/plans-manager";

export default async function AdminPlansPage() {
  const locale = await getLocale();
  const t = await getTranslations("admin");
  const allPlans = await db
    .select()
    .from(plans)
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));

  return (
    <PlansManager
      plans={allPlans.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        price: (p.priceCents / 100).toLocaleString(locale, {
          style: "currency",
          currency: p.currency.toUpperCase(),
        }),
        credits: Number(p.creditsPerMonth).toLocaleString(locale),
        active: p.active,
      }))}
      labels={{
        createPlan: t("createPlan"),
        planName: t("planName"),
        planPrice: t("planPrice"),
        planCredits: t("planCredits"),
        planActive: t("planActive"),
      }}
    />
  );
}

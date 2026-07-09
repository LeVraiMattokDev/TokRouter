import { asc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { getSession, hasActiveSubscription } from "@/lib/session";
import { SubscribeButton } from "./subscribe-button";

export default async function SubscribePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await getSession();
  if (!session) redirect({ href: "/login", locale });
  if (await hasActiveSubscription(session!.user.id)) {
    redirect({ href: "/chat", locale });
  }

  const t = await getTranslations("subscribe");
  const tLanding = await getTranslations("landing");

  const activePlans = await db
    .select()
    .from(plans)
    .where(eq(plans.active, true))
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));

  return (
    <div className="min-h-screen px-6 py-16 max-w-5xl mx-auto">
      <h1 className="text-4xl font-black text-center">{t("title")}</h1>
      <p className="mt-4 text-center font-medium">
        <span className="nb-tag bg-yellow">{t("subtitle")}</span>
      </p>

      {activePlans.length === 0 ? (
        <p className="mt-16 text-center text-muted font-medium">
          {t("noPlans")}
        </p>
      ) : (
        <div className="mt-14 grid sm:grid-cols-3 gap-8">
          {activePlans.map((plan) => (
            <div key={plan.id} className="nb-card p-6 flex flex-col">
              <h3 className="font-black text-lg">{plan.name}</h3>
              {plan.description && (
                <p className="mt-1 text-sm text-muted font-medium">
                  {plan.description}
                </p>
              )}
              <p className="mt-4 text-4xl font-black">
                {(plan.priceCents / 100).toLocaleString(locale, {
                  style: "currency",
                  currency: plan.currency.toUpperCase(),
                })}
                <span className="text-sm font-bold text-muted">
                  {tLanding("perMonth")}
                </span>
              </p>
              <p className="mt-3 flex-1">
                <span className="nb-tag bg-yellow">
                  {tLanding("creditsIncluded", {
                    credits: Number(plan.creditsPerMonth).toLocaleString(
                      locale,
                    ),
                  })}
                </span>
              </p>
              <SubscribeButton planId={plan.id} label={t("subscribeButton")} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

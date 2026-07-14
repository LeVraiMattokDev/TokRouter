import { asc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { getSession, getUserSubscription } from "@/lib/session";
import { isAdminForcedSubscription } from "@/lib/stripe";
import { SubscribeButton } from "./subscribe-button";

function FaqItem({
  question,
  answer,
}: {
  question: string;
  answer: string;
}) {
  return (
    <details className="nb-flat group">
      <summary className="px-5 py-4 font-bold cursor-pointer select-none hover:bg-yellow transition-colors list-none flex items-center justify-between gap-3">
        {question}
        <span className="text-lg group-open:rotate-45 transition-transform duration-200">
          +
        </span>
      </summary>
      <div className="px-5 pb-4 text-sm font-medium text-muted leading-relaxed">
        {answer}
      </div>
    </details>
  );
}

export default async function SubscribePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await getSession();
  if (!session) redirect({ href: "/login", locale });
  const userId = session!.user.id;

  const t = await getTranslations("subscribe");
  const tLanding = await getTranslations("landing");

  const activePlans = await db
    .select()
    .from(plans)
    .where(eq(plans.active, true))
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));

  const sub = await getUserSubscription(userId);
  // Un plan attribué par l'administration est une autorisation locale, pas un
  // abonnement réglé. Il ne doit pas empêcher l'utilisateur de passer par le
  // Checkout ni être présenté comme un forfait payé.
  const billingSubscription =
    sub &&
    !sub.stripeSubscriptionId.startsWith("dev_") &&
    !isAdminForcedSubscription(sub.stripeSubscriptionId)
      ? sub
      : null;
  const currentPlanId = billingSubscription?.planId ?? null;

  // Determine most-popular plan (middle index if 3+ plans)
  const mostPopularIdx =
    activePlans.length >= 3 ? Math.floor(activePlans.length / 2) : -1;

  return (
    <div className="px-6 py-16 max-w-5xl mx-auto">
      {/* Page heading */}
      <div className="text-center">
        <h1 className="text-4xl font-black">
          {billingSubscription ? t("yourPlan") : t("title")}
        </h1>
        <p className="mt-4 text-muted font-medium max-w-lg mx-auto">
          {billingSubscription ? t("changePlan") : t("subtitle")}
        </p>
      </div>

      {/* Empty state */}
      {activePlans.length === 0 ? (
        <div className="mt-16 nb-card p-10 text-center">
          <p className="text-lg font-bold text-muted">{t("noPlans")}</p>
          <p className="mt-2 text-sm text-muted font-medium">
            {t("noPlansHint")}
          </p>
        </div>
      ) : (
        <>
          {/* Plans grid */}
          <div className="mt-14 grid sm:grid-cols-3 gap-6 lg:gap-8">
            {activePlans.map((plan, idx) => {
              const isCurrent = plan.id === currentPlanId;
              const isMostPopular = idx === mostPopularIdx;
              const currentCredits = currentPlanId
                ? Number(
                    activePlans.find((p) => p.id === currentPlanId)
                      ?.creditsPerMonth ?? 0,
                  )
                : 0;
              const thisCredits = Number(plan.creditsPerMonth);
              const isUpgrade =
                currentPlanId && !isCurrent && thisCredits > currentCredits;
              const isDowngrade =
                currentPlanId && !isCurrent && thisCredits < currentCredits;

              return (
                <div
                  key={plan.id}
                  className={`nb-card p-6 flex flex-col relative ${
                    isCurrent
                      ? "ring-2 ring-green"
                      : isMostPopular
                        ? "ring-2 ring-yellow"
                        : ""
                  }`}
                >
                  {/* Most popular badge */}
                  {isMostPopular && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 nb-tag bg-yellow text-xs px-3 whitespace-nowrap">
                      {t("mostPopular")}
                    </span>
                  )}

                  <h3 className="font-black text-xl">{plan.name}</h3>
                  {plan.description && (
                    <p className="mt-2 text-sm text-muted font-medium leading-relaxed">
                      {plan.description}
                    </p>
                  )}

                  <p className="mt-5 text-4xl font-black tracking-tight">
                    {(plan.priceCents / 100).toLocaleString(locale, {
                      style: "currency",
                      currency: plan.currency.toUpperCase(),
                    })}
                    <span className="text-sm font-bold text-muted">
                      {tLanding("perMonth")}
                    </span>
                  </p>

                  <p className="mt-3">
                    <span className="nb-tag bg-yellow">
                      {tLanding("creditsIncluded", {
                        credits: thisCredits.toLocaleString(locale),
                      })}
                    </span>
                  </p>

                  <div className="flex-1" />

                  {billingSubscription ? (
                    isCurrent ? (
                      <div className="mt-6">
                        <span className="nb-tag bg-green block text-center text-sm py-1">
                          ✓ {t("currentPlan")}
                        </span>
                        {billingSubscription.currentPeriodEnd && (
                          <p className="text-xs text-muted text-center mt-2 font-medium">
                            {t("renewsOn", {
                              date: new Date(
                                billingSubscription.currentPeriodEnd,
                              ).toLocaleDateString(locale),
                            })}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="mt-6 space-y-2">
                        <SubscribeButton
                          planId={plan.id}
                          label={isUpgrade ? t("upgrade") : t("downgrade")}
                          variant={isUpgrade ? "upgrade" : "downgrade"}
                        />
                        <p className="text-xs text-muted text-center font-medium">
                          {isUpgrade
                            ? t("upgradeExplainer")
                            : t("downgradeExplainer")}
                        </p>
                      </div>
                    )
                  ) : (
                    <SubscribeButton
                      planId={plan.id}
                      label={t("subscribeButton")}
                      variant="subscribe"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* FAQ section */}
          <section className="mt-20">
            <h2 className="text-3xl font-black text-center mb-8">
              <span className="bg-pink px-2 border-2 border-ink rounded-md inline-block -rotate-1">
                {t("faqTitle")}
              </span>
            </h2>
            <div className="max-w-2xl mx-auto space-y-3">
              {(
                [
                  ["faqCreditsQ", "faqCreditsA"],
                  ["faqCancelQ", "faqCancelA"],
                  ["faqUpgradeQ", "faqUpgradeA"],
                  ["faqInvoiceQ", "faqInvoiceA"],
                ] as const
              ).map(([qKey, aKey]) => (
                <FaqItem
                  key={qKey}
                  question={t(qKey)}
                  answer={t(aKey)}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

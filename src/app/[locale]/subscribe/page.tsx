import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getActivePlans } from "@/lib/pricing";
import { getSession, getUserSubscription } from "@/lib/session";
import { SubscribeButton } from "./subscribe-button";

// Contenu dupliqué avec /pricing (public, sans connexion) : /subscribe est le
// flux de paiement authentifié, pas une page destinée au référencement.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

function FaqItem({
  question,
  answer,
}: {
  question: string;
  answer: string;
}) {
  return (
    <details className="nb-flat group overflow-hidden">
      <summary className="px-5 py-4 font-bold cursor-pointer select-none hover:bg-yellow/15 transition-colors list-none flex items-center justify-between gap-3">
        {question}
        <span className="text-lg shrink-0 group-open:rotate-45 transition-transform duration-200">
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

  const activePlans = await getActivePlans();

  const sub = await getUserSubscription(userId);
  // Un plan attribué par l'administration reste bien visible pour l'utilisateur.
  // Sa montée vers une autre offre est néanmoins envoyée vers Stripe par
  // /api/stripe/change-plan, car cette attribution n'a pas été réglée.
  const currentPlanId = sub?.planId ?? null;

  // Determine most-popular plan (middle index if 3+ plans)
  const mostPopularIdx =
    activePlans.length >= 3 ? Math.floor(activePlans.length / 2) : -1;

  return (
    <div className="px-6 py-16 max-w-5xl mx-auto">
      {/* Page heading */}
      <div className="text-center">
        <h1 className="text-4xl font-black">
          {sub ? t("yourPlan") : t("title")}
        </h1>
        <p className="mt-4 text-muted font-medium max-w-lg mx-auto">
          {sub ? t("changePlan") : t("subtitle")}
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
          <div className="mt-14 flex flex-wrap justify-center gap-6 lg:gap-8">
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

              return (
                <div
                  key={plan.id}
                  className={`nb-card p-6 flex flex-col relative w-full sm:w-80 ${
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

                  {sub ? (
                    isCurrent ? (
                      <div className="mt-6">
                        <span className="nb-tag bg-green block text-center text-sm py-1">
                          ✓ {t("currentPlan")}
                        </span>
                        {sub.currentPeriodEnd && (
                          <p className="text-xs text-muted text-center mt-2 font-medium">
                            {t("renewsOn", {
                              date: new Date(
                                sub.currentPeriodEnd,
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

import type { Metadata } from "next";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { models } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { getPublicPricingData } from "@/lib/pricing";
import { estimateDisplayRates } from "@/lib/openrouter";
import { getSession } from "@/lib/session";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pricing" });
  return {
    title: `${t("title")} — TokRouter`,
    description: t("subtitle"),
    alternates: {
      canonical: locale === "fr" ? "/pricing" : `/${locale}/pricing`,
    },
  };
}

export default async function PricingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const numberLocale = locale === "en" ? "en-US" : "fr-CH";
  const t = await getTranslations("pricing");
  const tLanding = await getTranslations("landing");

  const [session, { plans: activePlans, config }] = await Promise.all([
    getSession(),
    getPublicPricingData(),
  ]);

  // Modèle représentatif (le moins cher parmi ceux avec un prix connu) pour
  // un exemple de calcul chiffré fondé sur de vraies données, pas inventées.
  const [exampleModel] = await db
    .select()
    .from(models)
    .where(and(eq(models.enabled, true), isNotNull(models.promptPrice)))
    .orderBy(asc(models.promptPrice))
    .limit(1);

  const exampleInputTokens = 10_000;
  const exampleOutputTokens = 2_000;
  let example: {
    name: string;
    promptRate: number;
    completionRate: number;
    baseCredits: number;
    inputCost: number;
    outputCost: number;
    total: number;
  } | null = null;

  if (exampleModel) {
    const { promptRate, completionRate } = estimateDisplayRates(
      exampleModel,
      config.marginPercent,
    );
    if (promptRate !== null && completionRate !== null) {
      const baseCredits =
        exampleModel.chatBaseCredits !== null
          ? Number(exampleModel.chatBaseCredits)
          : config.chatBaseCredits;
      const inputCost = (exampleInputTokens / 1_000_000) * promptRate;
      const outputCost = (exampleOutputTokens / 1_000_000) * completionRate;
      example = {
        name: exampleModel.displayName ?? exampleModel.name,
        promptRate,
        completionRate,
        baseCredits,
        inputCost,
        outputCost,
        total: baseCredits + inputCost + outputCost,
      };
    }
  }

  const fmt = (n: number, digits = 2) =>
    n.toLocaleString(numberLocale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: 4,
    });

  return (
    <div className="min-h-screen">
      <section className="max-w-4xl mx-auto text-center px-4 pt-14 pb-8 sm:px-6 sm:pt-20 sm:pb-10">
        <span className="nb-tag bg-yellow mb-4 inline-block">{t("badge")}</span>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight">{t("title")}</h1>
        <p className="mt-4 text-lg text-muted font-medium max-w-2xl mx-auto leading-relaxed">
          {t("subtitle")}
        </p>
      </section>

      {/* ---------- Plans ---------- */}
      <section className="max-w-5xl mx-auto px-4 pb-16 sm:px-6">
        {activePlans.length === 0 ? (
          <div className="nb-card p-10 text-center">
            <p className="text-lg font-bold text-muted">{t("noPlans")}</p>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-6 lg:gap-8">
            {activePlans.map((plan) => (
              <div
                key={plan.id}
                className="nb-card p-6 flex flex-col w-full sm:w-80"
              >
                <h3 className="font-black text-xl">{plan.name}</h3>
                {plan.description && (
                  <p className="mt-2 text-sm text-muted font-medium leading-relaxed">
                    {plan.description}
                  </p>
                )}
                <p className="mt-5 text-4xl font-black tracking-tight">
                  {(plan.priceCents / 100).toLocaleString(numberLocale, {
                    style: "currency",
                    currency: plan.currency.toUpperCase(),
                  })}
                  <span className="text-sm font-bold text-muted">{tLanding("perMonth")}</span>
                </p>
                <p className="mt-1 text-xs text-muted font-medium">{t("vatIncluded")}</p>
                <p className="mt-3">
                  <span className="nb-tag bg-yellow">
                    {tLanding("creditsIncluded", {
                      credits: Number(plan.creditsPerMonth).toLocaleString(numberLocale),
                    })}
                  </span>
                </p>
                <div className="flex-1" />
                <Link
                  href={session ? "/subscribe" : "/register"}
                  className="nb-btn bg-blue mt-6 text-center"
                >
                  {session ? t("ctaGoToSubscribe") : t("ctaSubscribe")}
                </Link>
              </div>
            ))}
          </div>
        )}
        {!session && (
          <p className="mt-6 text-center text-sm text-muted font-medium">
            {t("alreadyHaveAccount")}{" "}
            <Link href="/login" className="font-bold underline decoration-2">
              {t("logIn")}
            </Link>
          </p>
        )}
      </section>

      {/* ---------- Comment sont calculés les coûts ---------- */}
      <section className="max-w-3xl mx-auto px-4 pb-16 sm:px-6">
        <h2 className="text-2xl font-black mb-4 text-center">
          <span className="bg-blue px-2 border-2 border-ink rounded-md inline-block -rotate-1">
            {t("howCostsTitle")}
          </span>
        </h2>
        <div className="nb-card p-6 space-y-3 text-sm font-medium leading-relaxed">
          <p>{t("howCostsIntro", { margin: config.marginPercent })}</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>{t("howCostsCreditValue")}</li>
            <li>{t("howCostsExactUsage")}</li>
            {config.chatBaseCredits > 0 && (
              <li>{t("howCostsBaseFee", { base: config.chatBaseCredits })}</li>
            )}
          </ul>
        </div>

        {example && (
          <div className="nb-card mt-4 p-6 bg-yellow">
            <p className="text-xs font-black uppercase mb-3">
              {t("exampleTitle", { model: example.name })}
            </p>
            <div className="font-mono text-sm space-y-1">
              <p>
                {t("exampleInputLine", {
                  tokens: exampleInputTokens.toLocaleString(numberLocale),
                  rate: fmt(example.promptRate),
                })}{" "}
                = {fmt(example.inputCost, 4)} {t("credits")}
              </p>
              <p>
                {t("exampleOutputLine", {
                  tokens: exampleOutputTokens.toLocaleString(numberLocale),
                  rate: fmt(example.completionRate),
                })}{" "}
                = {fmt(example.outputCost, 4)} {t("credits")}
              </p>
              {example.baseCredits > 0 && (
                <p>
                  {t("exampleBaseLine")} = {fmt(example.baseCredits, 4)} {t("credits")}
                </p>
              )}
              <p className="pt-2 border-t-2 border-ink font-bold">
                {t("exampleTotalLine")} = {fmt(example.total, 4)} {t("credits")}
              </p>
            </div>
            <p className="mt-3 text-xs font-medium">{t("exampleNote")}</p>
          </div>
        )}
      </section>

      {/* ---------- Recharges, gratuit, limites, résiliation ---------- */}
      <section className="max-w-3xl mx-auto px-4 pb-16 sm:px-6 grid gap-4 sm:grid-cols-2">
        <div className="nb-card p-5">
          <h3 className="font-black mb-2">{t("topupTitle")}</h3>
          <p className="text-sm font-medium leading-relaxed">
            {t("topupBody", {
              min: config.topupMinEuros,
              max: config.topupMaxEuros,
              rate: (config.topupCentsPerCredit / 100).toFixed(2),
            })}
          </p>
        </div>
        <div className="nb-card p-5">
          <h3 className="font-black mb-2">{t("freeTierTitle")}</h3>
          <p className="text-sm font-medium leading-relaxed">
            {t("freeTierBody", {
              chars: config.freeTierCharLimit,
              msgs: config.freeTierMsgLimit,
            })}
          </p>
        </div>
        <div className="nb-card p-5">
          <h3 className="font-black mb-2">{t("rateLimitTitle")}</h3>
          <p className="text-sm font-medium leading-relaxed">
            {t("rateLimitBody", { limit: config.apiRateLimitPerMinute })}
          </p>
        </div>
        <div className="nb-card p-5">
          <h3 className="font-black mb-2">{t("cancelTitle")}</h3>
          <p className="text-sm font-medium leading-relaxed">
            {t("cancelBody")}{" "}
            <Link href="/legal/sale" className="font-bold underline decoration-2">
              {t("readSaleTerms")}
            </Link>
          </p>
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-4 pb-20 sm:px-6 text-center text-sm font-medium text-muted">
        {t("moreInfo")}{" "}
        <Link href="/models" className="font-bold underline decoration-2 text-ink">
          {t("viewModels")}
        </Link>{" "}
        {t("or")}{" "}
        <Link href="/docs" className="font-bold underline decoration-2 text-ink">
          {t("viewDocs")}
        </Link>
        .
      </section>
    </div>
  );
}

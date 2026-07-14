import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/session";

const featureColors = ["bg-blue", "bg-pink", "bg-yellow", "bg-green"] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "landing" });
  return {
    title: `TokRouter — ${t("heroBadge")}`,
    description: t("heroSubtitle"),
  };
}

export default async function LandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Les identifiants de route (fr/en) ne sont pas des locales ICU complètes
  // sur tous les serveurs Node. Utiliser des locales BCP-47 explicites évite
  // que le rendu de la page d'accueil tombe en erreur.
  const numberLocale = locale === "en" ? "en-US" : "fr-CH";
  const t = await getTranslations("landing");
  const tNav = await getTranslations("nav");
  const session = await getSession();

  const activePlans = await db
    .select()
    .from(plans)
    .where(eq(plans.active, true))
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));

  const cheapestPlan = activePlans[0] ?? null;

  return (
    <main className="flex-1">
      {/* ---------- Hero ---------- */}
      <section className="max-w-4xl mx-auto text-center px-4 pt-14 pb-8 sm:px-6 sm:pt-20 sm:pb-12">
        <span className="nb-tag bg-yellow mb-6 inline-block">
          {t("heroBadge")}
        </span>
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.05] mt-4">
          {t("heroTitle")}
        </h1>
        <p className="mt-6 text-lg max-w-2xl mx-auto text-muted font-medium leading-relaxed">
          {t("heroSubtitle")}
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link
            href={session ? "/chat" : "/register"}
            className="nb-btn nb-btn-lg bg-yellow text-base"
          >
            {t("cta")} →
          </Link>
          <Link
            href="#pricing"
            className="nb-btn nb-btn-lg bg-card text-base"
          >
            {t("viewPlans")}
          </Link>
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section
        id="features"
        className="max-w-6xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20"
      >
        <h2 className="text-3xl font-black text-center mb-10">
          <span className="bg-blue px-2 border-2 border-ink rounded-md inline-block -rotate-1">
            {t("featuresTitle")}
          </span>
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 sm:gap-6">
          {(
            [
              ["featureChatTitle", "featureChatDesc"],
              ["featureApiTitle", "featureApiDesc"],
              ["featurePrivacyTitle", "featurePrivacyDesc"],
              ["featureBillingTitle", "featureBillingDesc"],
            ] as const
          ).map(([title, desc], i) => (
            <div key={title} className={`nb-card p-6 ${featureColors[i]}`}>
              <h3 className="font-black text-lg">{t(title)}</h3>
              <p className="mt-2 text-sm font-medium">{t(desc)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Pricing teaser ---------- */}
      <section
        id="pricing"
        className="max-w-5xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20"
      >
        <h2 className="text-3xl font-black text-center mb-10">
          <span className="bg-green px-2 border-2 border-ink rounded-md inline-block -rotate-1">
            {t("pricingTeaserTitle")}
          </span>
        </h2>

        {cheapestPlan ? (
          <div className="flex flex-col items-center">
            <div className="nb-card p-8 max-w-sm w-full text-center bg-yellow">
              <h3 className="font-black text-xl">{cheapestPlan.name}</h3>
              {cheapestPlan.description && (
                <p className="mt-2 text-sm text-muted font-medium">
                  {cheapestPlan.description}
                </p>
              )}
              <p className="mt-5 text-5xl font-black">
                {(cheapestPlan.priceCents / 100).toLocaleString(numberLocale, {
                  style: "currency",
                  currency: cheapestPlan.currency.toUpperCase(),
                })}
                <span className="text-base font-bold text-muted">
                  {t("perMonth")}
                </span>
              </p>
              <p className="mt-4">
                <span className="nb-tag bg-card">
                  {t("creditsIncluded", {
                    credits:
                      Number(
                        cheapestPlan.creditsPerMonth,
                      ).toLocaleString(numberLocale),
                  })}
                </span>
              </p>
              <p className="mt-5 text-sm font-medium text-muted">
                {t("pricingTeaserDesc")}
              </p>
              <Link
                href="/subscribe"
                className="nb-btn nb-btn-lg bg-blue mt-6 inline-flex"
              >
                {t("pricingTeaserCta")} →
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-center text-muted font-medium">
            {t("noPlans")}
          </p>
        )}
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="max-w-4xl mx-auto text-center px-4 pb-20 sm:px-6 sm:pb-28">
        <div className="nb-card p-8 sm:p-12 bg-pink">
          <h2 className="text-3xl sm:text-4xl font-black">
            {t("finalCtaTitle")}
          </h2>
          <p className="mt-4 text-lg font-medium max-w-xl mx-auto">
            {t("finalCtaSubtitle")}
          </p>
          <Link
            href={session ? "/chat" : "/register"}
            className="nb-btn nb-btn-lg bg-yellow mt-8 inline-flex text-base"
          >
            {t("finalCtaButton")} →
          </Link>
        </div>
      </section>
    </main>
  );
}

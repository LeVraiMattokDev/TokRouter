import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CodeSnippet } from "@/components/code-snippet";
import { Link } from "@/i18n/navigation";
import { API_BASE_URL } from "@/lib/site";
import { getPricingConfig, getActivePlans } from "@/lib/pricing";
import { getSession } from "@/lib/session";

const featureColors = ["bg-blue", "bg-pink", "bg-yellow", "bg-green"] as const;
const demoColors = ["bg-blue", "bg-yellow", "bg-pink", "bg-green"] as const;

const CODE_EXAMPLE = `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.TOKROUTER_API_KEY,
  baseURL: "${API_BASE_URL}",
});

const response = await client.chat.completions.create({
  model: "openai/gpt-4o-mini",
  messages: [
    { role: "user", content: "Bonjour" },
  ],
});

console.log(response.choices[0].message.content);`;

type ComparisonCell = "yes" | "varies" | "no";

const COMPARISON_ROWS: {
  labelKey: string;
  tokrouter: ComparisonCell;
  router: ComparisonCell;
  direct: ComparisonCell;
}[] = [
  { labelKey: "comparisonRowApi", tokrouter: "yes", router: "yes", direct: "no" },
  { labelKey: "comparisonRowChat", tokrouter: "yes", router: "varies", direct: "no" },
  { labelKey: "comparisonRowBilling", tokrouter: "yes", router: "yes", direct: "no" },
  { labelKey: "comparisonRowFrench", tokrouter: "yes", router: "varies", direct: "varies" },
  { labelKey: "comparisonRowSupport", tokrouter: "yes", router: "varies", direct: "varies" },
  { labelKey: "comparisonRowTracking", tokrouter: "yes", router: "varies", direct: "varies" },
  { labelKey: "comparisonRowSdk", tokrouter: "yes", router: "varies", direct: "no" },
  { labelKey: "comparisonRowCredits", tokrouter: "yes", router: "varies", direct: "no" },
];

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
  const tCommon = await getTranslations("common");
  const session = await getSession();

  const [activePlans, pricingConfig] = await Promise.all([
    getActivePlans(),
    getPricingConfig(),
  ]);

  const cheapestPlan = activePlans[0] ?? null;
  const faqItems = t.raw("faqItems") as { q: string; a: string }[];

  const comparisonCellLabel = (cell: ComparisonCell) =>
    cell === "yes" ? t("comparisonYes") : cell === "varies" ? t("comparisonVaries") : t("comparisonNo");
  const comparisonCellClass = (cell: ComparisonCell) =>
    cell === "yes" ? "font-bold" : "text-muted";

  const demoItems = [
    ["demoChatTitle", "demoChatDesc"],
    ["demoCatalogTitle", "demoCatalogDesc"],
    ["demoKeysTitle", "demoKeysDesc"],
    ["demoUsageTitle", "demoUsageDesc"],
  ] as const;

  const steps = [
    ["step1Title", "step1Desc"],
    ["step2Title", "step2Desc"],
    ["step3Title", "step3Desc"],
  ] as const;

  return (
    <main className="flex-1">
      {/* ---------- Hero ---------- */}
      <section className="max-w-5xl mx-auto px-4 pt-14 pb-8 sm:px-6 sm:pt-20 sm:pb-12">
        <div className="text-center max-w-3xl mx-auto">
          <span className="nb-tag bg-yellow mb-6 inline-block">{t("heroBadge")}</span>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.05] mt-4">
            {t("heroTitle")}
          </h1>
          <p className="mt-6 text-lg text-muted font-medium leading-relaxed">
            {t("heroSubtitle")}
          </p>
          <p className="mt-3 text-sm font-bold">{t("heroCompat")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href={session ? "/chat" : "/register"}
              className="nb-btn nb-btn-lg bg-yellow text-base"
            >
              {t("cta")} →
            </Link>
            <Link href="/docs" className="nb-btn nb-btn-lg bg-card text-base">
              {t("viewDocs")}
            </Link>
          </div>
        </div>

        <div className="mt-12 max-w-2xl mx-auto">
          <CodeSnippet code={CODE_EXAMPLE} copyLabel={tCommon("copy")} copiedLabel={tCommon("copied")} />
        </div>
      </section>

      {/* ---------- Démonstration produit ---------- */}
      <section className="max-w-6xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-3xl font-black">
            <span className="bg-pink px-2 border-2 border-ink rounded-md inline-block -rotate-1">
              {t("demoTitle")}
            </span>
          </h2>
          <p className="mt-4 text-muted font-medium">{t("demoSubtitle")}</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 sm:gap-6">
          {demoItems.map(([title, desc], i) => (
            <div key={title} className="nb-card p-6">
              <span className={`nb-tag ${demoColors[i]} mb-3 inline-block`}>0{i + 1}</span>
              <h3 className="font-black text-lg">{t(title)}</h3>
              <p className="mt-2 text-sm font-medium text-muted">{t(desc)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Features ---------- */}
      <section id="features" className="max-w-6xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20">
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

      {/* ---------- Fonctionnement ---------- */}
      <section className="max-w-5xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-3xl font-black">
            <span className="bg-yellow px-2 border-2 border-ink rounded-md inline-block -rotate-1">
              {t("howItWorksTitle")}
            </span>
          </h2>
          <p className="mt-4 text-muted font-medium">{t("howItWorksSubtitle")}</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-3 sm:gap-6">
          {steps.map(([title, desc], i) => (
            <div key={title} className="nb-card p-6">
              <span className="font-mono text-3xl font-black text-muted">0{i + 1}</span>
              <h3 className="mt-2 font-black text-lg">{t(title)}</h3>
              <p className="mt-2 text-sm font-medium text-muted leading-relaxed">{t(desc)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Pricing teaser ---------- */}
      <section id="pricing" className="max-w-5xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20">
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
                <p className="mt-2 text-sm text-muted font-medium">{cheapestPlan.description}</p>
              )}
              <p className="mt-5 text-5xl font-black">
                {(cheapestPlan.priceCents / 100).toLocaleString(numberLocale, {
                  style: "currency",
                  currency: cheapestPlan.currency.toUpperCase(),
                })}
                <span className="text-base font-bold text-muted">{t("perMonth")}</span>
              </p>
              <p className="mt-4">
                <span className="nb-tag bg-card">
                  {t("creditsIncluded", {
                    credits: Number(cheapestPlan.creditsPerMonth).toLocaleString(numberLocale),
                  })}
                </span>
              </p>
              <p className="mt-5 text-sm font-medium text-muted">{t("pricingTeaserDesc")}</p>
              <Link href="/pricing" className="nb-btn nb-btn-lg bg-blue mt-6 inline-flex">
                {t("pricingTeaserCta")} →
              </Link>
            </div>
          </div>
        ) : (
          <p className="text-center text-muted font-medium">{t("noPlans")}</p>
        )}
      </section>

      {/* ---------- Comparaison ---------- */}
      <section className="max-w-5xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-3xl font-black">
            <span className="bg-pink px-2 border-2 border-ink rounded-md inline-block -rotate-1">
              {t("comparisonTitle")}
            </span>
          </h2>
          <p className="mt-4 text-muted font-medium">{t("comparisonSubtitle")}</p>
        </div>
        <div className="nb-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b-2 border-ink bg-card">
                <th className="py-3 px-4 font-black">{t("comparisonColFeature")}</th>
                <th className="py-3 px-4 font-black">{t("comparisonColTokRouter")}</th>
                <th className="py-3 px-4 font-black">{t("comparisonColRouter")}</th>
                <th className="py-3 px-4 font-black">{t("comparisonColDirect")}</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.labelKey} className="border-b border-ink/20">
                  <td className="py-3 px-4 font-bold">{t(row.labelKey)}</td>
                  <td className={`py-3 px-4 ${comparisonCellClass(row.tokrouter)}`}>
                    {comparisonCellLabel(row.tokrouter)}
                  </td>
                  <td className={`py-3 px-4 ${comparisonCellClass(row.router)}`}>
                    {comparisonCellLabel(row.router)}
                  </td>
                  <td className={`py-3 px-4 ${comparisonCellClass(row.direct)}`}>
                    {comparisonCellLabel(row.direct)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted font-medium">{t("comparisonNote")}</p>
      </section>

      {/* ---------- Confidentialité ---------- */}
      <section className="max-w-5xl mx-auto px-4 pb-16 sm:px-6 sm:pb-20">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-3xl font-black">
            <span className="bg-blue px-2 border-2 border-ink rounded-md inline-block -rotate-1">
              {t("privacyTitle")}
            </span>
          </h2>
          <p className="mt-4 text-muted font-medium">{t("privacySubtitle")}</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          {(
            [
              ["privacyReceiveTitle", "privacyReceiveBody"],
              ["privacyProvidersTitle", "privacyProvidersBody"],
              ["privacyRetentionTitle", "privacyRetentionBody"],
              ["privacyControlTitle", "privacyControlBody"],
            ] as const
          ).map(([title, desc]) => (
            <div key={title} className="nb-card p-5">
              <h3 className="font-black mb-2">{t(title)}</h3>
              <p className="text-sm font-medium text-muted leading-relaxed">{t(desc)}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center">
          <Link href="/legal/privacy" className="font-bold underline decoration-2">
            {t("privacyCta")} →
          </Link>
        </p>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="max-w-3xl mx-auto px-4 pb-20 sm:px-6">
        <div className="text-center mb-10">
          <h2 className="text-3xl font-black">
            <span className="bg-yellow px-2 border-2 border-ink rounded-md inline-block -rotate-1">
              {t("faqTitle")}
            </span>
          </h2>
          <p className="mt-4 text-muted font-medium">{t("faqSubtitle")}</p>
        </div>
        <div className="space-y-3">
          {faqItems.map((item, i) => (
            <details key={i} className="nb-flat group overflow-hidden">
              <summary className="px-5 py-4 font-bold cursor-pointer select-none hover:bg-yellow/15 transition-colors list-none flex items-center justify-between gap-3">
                {item.q}
                <span className="text-lg shrink-0 group-open:rotate-45 transition-transform duration-200">+</span>
              </summary>
              <div className="px-5 pb-4 text-sm font-medium text-muted leading-relaxed">
                {item.a.replace("{margin}", String(pricingConfig.marginPercent))}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="max-w-4xl mx-auto text-center px-4 pb-20 sm:px-6 sm:pb-28">
        <div className="nb-card p-8 sm:p-12 bg-pink">
          <h2 className="text-3xl sm:text-4xl font-black">{t("finalCtaTitle")}</h2>
          <p className="mt-4 text-lg font-medium max-w-xl mx-auto">{t("finalCtaSubtitle")}</p>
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

import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { models } from "@/db/schema";
import { estimateDisplayRates } from "@/lib/openrouter";
import { formatNumber, numberLocale } from "@/lib/numbers";
import {
  getApiRateLimitPerMinute,
  getChatBaseCredits,
  getMarginPercent,
} from "@/lib/settings";
import { RetryButton } from "@/components/retry-button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "models" });
  return {
    title: `${t("title")} — TokRouter`,
    description: t("subtitle"),
  };
}

function formatRate(rate: number | null, locale: string) {
  if (rate === null) return "—";
  return rate.toLocaleString(numberLocale(locale), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  });
}

export default async function ModelsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("models");

  const catalog = await Promise.all([
      db
        .select()
        .from(models)
        .where(eq(models.enabled, true))
        .orderBy(asc(models.name)),
      getMarginPercent(),
      getChatBaseCredits(),
      getApiRateLimitPerMinute(),
    ]).then(
      ([enabledModels, margin, globalBaseCredits, rateLimitPerMinute]) => ({
        enabledModels,
        margin,
        globalBaseCredits,
        rateLimitPerMinute,
      }),
      () => null,
    );

  if (!catalog) {
    return (
      <main className="page-shell models-page">
        <div className="page-intro">
          <span className="nb-tag bg-blue">{t("badge")}</span>
          <h1>{t("title")}</h1>
          <p>{t("subtitle")}</p>
        </div>
        <section className="service-error" role="alert" aria-live="polite">
          <span className="service-state-icon" aria-hidden="true">!</span>
          <div>
            <h2>{t("errorTitle")}</h2>
            <p>{t("errorDescription")}</p>
            <RetryButton label={t("retry")} pendingLabel={t("retrying")} />
          </div>
        </section>
      </main>
    );
  }

  const { enabledModels, margin, globalBaseCredits, rateLimitPerMinute } = catalog;

  const rows = enabledModels.map((m) => {
    const { promptRate, completionRate } = estimateDisplayRates(m, margin);
    const baseCredits =
      m.chatBaseCredits !== null ? Number(m.chatBaseCredits) : globalBaseCredits;
    return {
      id: m.id,
      // Un alias public (Admin → Modèles) remplace l'id réel ici aussi —
      // c'est exactement ce que l'API accepte/renvoie, jamais l'id interne.
      apiId: m.apiAlias ?? m.id,
      name: m.displayName ?? m.name,
      contextLength: m.contextLength,
      freeTierAccess: m.freeTierAccess,
      category: m.category,
      promptRate,
      completionRate,
      baseCredits,
    };
  });

  return (
    <main className="page-shell models-page">
      <div className="max-w-2xl">
        <span className="nb-tag bg-blue mb-4 inline-block">{t("badge")}</span>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        <p className="mt-3 text-muted font-medium leading-relaxed">
          {t("subtitle")}
        </p>
      </div>

      {/* Information de configuration, pas une alerte : le fond rose la faisait
          lire comme une erreur au chargement de la page. */}
      <div className="mt-8">
        <div className="notice">
          <span>
            <strong>{t("rateLimitLabel")}</strong>
            <br />
            {t("rateLimitNote", { limit: rateLimitPerMinute })}
          </span>
        </div>
      </div>

      <div className="responsive-table" tabIndex={0} role="region" aria-label={t("tableLabel")}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-ink bg-card">
              <th className="py-3 px-4 font-semibold">{t("colModel")}</th>
              <th className="py-3 px-4 font-semibold">{t("colApiId")}</th>
              <th className="py-3 px-4 font-semibold">{t("colCategory")}</th>
              <th className="py-3 px-4 text-right font-semibold">
                {t("colContext")}
              </th>
              <th className="py-3 px-4 text-right font-semibold">
                {t("colPromptPrice")}
              </th>
              <th className="py-3 px-4 text-right font-semibold">
                {t("colCompletionPrice")}
              </th>
              <th className="py-3 px-4 text-right font-semibold">
                {t("colBase")}
              </th>
              <th className="py-3 px-4 text-center font-semibold">
                {t("colFreeTier")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className="border-b border-ink/20 align-top">
                <td className="py-3 px-4 font-medium">{m.name}</td>
                <td className="py-3 px-4">
                  <code className="nb-flat inline-block px-2 py-1 text-xs font-mono">
                    {m.apiId}
                  </code>
                </td>
                <td className="py-3 px-4"><span className="nb-tag text-xs">{m.category ?? t("otherModels")}</span></td>
                <td className="py-3 px-4 text-right font-medium">
                  {m.contextLength
                    ? m.contextLength.toLocaleString(numberLocale(locale))
                    : "—"}
                </td>
                <td className="py-3 px-4 text-right font-mono">
                  {formatRate(m.promptRate, locale)}
                </td>
                <td className="py-3 px-4 text-right font-mono">
                  {formatRate(m.completionRate, locale)}
                </td>
                <td className="py-3 px-4 text-right font-mono">
                  {/* `toFixed` ignore la locale : cette colonne restait en
                      notation brute à côté des autres, formatées. */}
                  {m.baseCredits > 0 ? formatNumber(m.baseCredits, locale, 4) : "—"}
                </td>
                <td className="py-3 px-4 text-center">
                  {m.freeTierAccess ? (
                    <span className="nb-tag bg-green text-xs">
                      {t("freeTierYes")}
                    </span>
                  ) : (
                    <span className="text-muted text-xs font-medium">—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="py-6 px-4 text-center text-muted font-medium"
                >
                  {t("noModels")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="table-scroll-hint">{t("scrollHint")}</p>

      <p className="mt-4 text-xs text-muted font-medium leading-relaxed">
        {t("pricingUnit")}
      </p>
    </main>
  );
}

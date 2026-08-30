import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "about" });
  return { title: `${t("title")} — TokRouter`, description: t("mission") };
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("about");

  const facts = [
    ["factWho", "who"],
    ["factCountry", "country"],
    ["factStatus", "status"],
    ["factContact", "contact"],
  ] as const;

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-16 sm:px-6">
      <span className="nb-tag bg-green mb-4 inline-block">{t("badge")}</span>
      <h1 className="text-4xl font-semibold tracking-tight">{t("title")}</h1>

      <div className="nb-card p-6 mt-8 bg-yellow">
        <p className="font-semibold text-lg">{t("mission")}</p>
      </div>

      <div className="nb-card mt-6 divide-y-2 divide-ink/10">
        {facts.map(([labelKey, valueKey]) => (
          <div key={labelKey} className="p-4 flex flex-wrap items-baseline gap-2 justify-between">
            <span className="font-medium text-sm text-muted">{t(labelKey)}</span>
            <span className="font-medium">
              {valueKey === "contact" ? (
                <a href="mailto:contact@mattok.ch" className="underline decoration-2 hover:bg-yellow">
                  contact@mattok.ch
                </a>
              ) : (
                t(valueKey)
              )}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-8 space-y-2 text-sm font-medium">
        <p>
          <Link href="/discord" className="font-medium underline decoration-2">
            {t("discordLink")}
          </Link>
        </p>
        <p>
          {t("transparencyIntro")}{" "}
          <Link href="/pricing" className="font-medium underline decoration-2">
            {t("transparencyPricing")}
          </Link>
          {" · "}
          <Link href="/providers" className="font-medium underline decoration-2">
            {t("transparencyProviders")}
          </Link>
          {" · "}
          <Link href="/status" className="font-medium underline decoration-2">
            {t("transparencyStatus")}
          </Link>
        </p>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { getPublishedChangelog } from "@/lib/changelog-store";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "changelog" });
  return { title: `${t("title")} — TokRouter`, description: t("subtitle") };
}

const typeColor: Record<string, string> = {
  feature: "bg-blue",
  fix: "bg-green",
  breaking: "bg-pink",
};

export default async function ChangelogPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("changelog");
  const isEn = locale === "en";

  const entries = await getPublishedChangelog();

  return (
    <div className="page-shell">
      <div className="page-intro">
        <span className="nb-tag bg-blue inline-block">{t("badge")}</span>
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </div>

      {entries.length === 0 ? (
        <p className="notice mt-10">{t("empty")}</p>
      ) : (
        <div className="mt-10 max-w-2xl space-y-5">
          {entries.map((entry) => (
            <article key={entry.id} className="nb-card p-5">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-medium text-muted">{entry.entryDate}</span>
                <span className={`nb-tag text-xs ${typeColor[entry.type]}`}>
                  {t(`type_${entry.type}`)}
                </span>
              </div>
              <h2 className="font-semibold">{isEn ? entry.titleEn : entry.titleFr}</h2>
              <p className="mt-1 text-sm font-medium leading-relaxed text-muted">
                {isEn ? entry.descriptionEn : entry.descriptionFr}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

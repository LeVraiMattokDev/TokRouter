import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CHANGELOG } from "@/lib/changelog";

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

  const entries = [...CHANGELOG].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-16 sm:px-6">
      <span className="nb-tag bg-yellow mb-4 inline-block">{t("badge")}</span>
      <h1 className="text-4xl font-black tracking-tight">{t("title")}</h1>
      <p className="mt-4 text-muted font-medium leading-relaxed">{t("subtitle")}</p>

      <div className="mt-10 space-y-5">
        {entries.map((entry, i) => (
          <div key={i} className="nb-card p-5">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="font-mono text-xs font-bold text-muted">{entry.date}</span>
              <span className={`nb-tag text-xs ${typeColor[entry.type]}`}>{t(`type_${entry.type}`)}</span>
            </div>
            <h2 className="font-black">{isEn ? entry.title.en : entry.title.fr}</h2>
            <p className="mt-1 text-sm font-medium text-muted leading-relaxed">
              {isEn ? entry.description.en : entry.description.fr}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

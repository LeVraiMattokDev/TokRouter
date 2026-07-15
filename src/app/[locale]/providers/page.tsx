import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isConfirmed, SUBPROCESSORS, type Confirmable } from "@/lib/subprocessors";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "providers" });
  return { title: `${t("title")} — TokRouter`, description: t("subtitle") };
}

const categoryColor: Record<string, string> = {
  payment: "bg-yellow",
  "ai-inference": "bg-blue",
  hosting: "bg-green",
  email: "bg-pink",
};

export default async function ProvidersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("providers");
  const isEn = locale === "en";
  const isDev = process.env.NODE_ENV !== "production";

  // En production, un champ non confirmé ne s'affiche jamais comme une
  // information certaine : on affiche une formulation neutre à la place. En
  // développement, on rend le manque visible pour que l'admin le complète
  // avant publication.
  function renderField(value: Confirmable) {
    if (isConfirmed(value)) return value;
    return isDev ? t("toConfirmDev") : t("notPublished");
  }

  return (
    <div className="min-h-screen max-w-4xl mx-auto px-4 py-16 sm:px-6">
      <span className="nb-tag bg-blue mb-4 inline-block">{t("badge")}</span>
      <h1 className="text-4xl font-black tracking-tight">{t("title")}</h1>
      <p className="mt-4 text-muted font-medium leading-relaxed max-w-2xl">{t("subtitle")}</p>

      <div className="mt-10 grid gap-5">
        {SUBPROCESSORS.map((sub) => (
          <div key={sub.id} className="nb-card p-6">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span className={`nb-tag ${categoryColor[sub.category]}`}>{t(`category_${sub.category}`)}</span>
              <h2 className="font-black text-lg">{renderField(sub.name)}</h2>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 text-sm">
              <div>
                <dt className="font-bold text-xs uppercase text-muted">{t("fieldRole")}</dt>
                <dd className="mt-1 font-medium">{isEn ? sub.role.en : sub.role.fr}</dd>
              </div>
              <div>
                <dt className="font-bold text-xs uppercase text-muted">{t("fieldData")}</dt>
                <dd className="mt-1 font-medium">{isEn ? sub.dataShared.en : sub.dataShared.fr}</dd>
              </div>
              <div>
                <dt className="font-bold text-xs uppercase text-muted">{t("fieldRegion")}</dt>
                <dd className="mt-1 font-medium">{renderField(sub.region)}</dd>
              </div>
              <div>
                <dt className="font-bold text-xs uppercase text-muted">{t("fieldRetention")}</dt>
                <dd className="mt-1 font-medium">{renderField(sub.retentionPolicy)}</dd>
              </div>
            </dl>
            {sub.policyUrl && (
              <a
                href={sub.policyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block text-sm font-bold underline decoration-2"
              >
                {t("readPolicy")} →
              </a>
            )}
          </div>
        ))}
      </div>

      <p className="mt-8 text-xs text-muted font-medium leading-relaxed">{t("footnote")}</p>
    </div>
  );
}

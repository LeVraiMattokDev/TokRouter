import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { isConfirmed } from "@/lib/subprocessors";
import { getSubprocessors } from "@/lib/subprocessors-store";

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
  const subprocessors = await getSubprocessors();

  // Un champ vide n'est jamais affiché comme une information certaine : la
  // page annonce explicitement qu'elle ne la publie pas. En développement, le
  // manque est signalé pour que l'administrateur le complète avant publication.
  function renderField(value: string) {
    if (isConfirmed(value)) return value;
    return isDev ? t("toConfirmDev") : t("notPublished");
  }

  return (
    <div className="page-shell">
      <div className="page-intro">
        <span className="nb-tag bg-blue inline-block">{t("badge")}</span>
        <h1>{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </div>

      {subprocessors.length === 0 ? (
        <p className="notice mt-10">{t("empty")}</p>
      ) : (
        <div className="mt-10 grid gap-5">
          {subprocessors.map((sub) => (
            <article key={sub.id} className="nb-card p-6">
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <span className={`nb-tag ${categoryColor[sub.category]}`}>
                  {t(`category_${sub.category}`)}
                </span>
                <h2 className="text-lg font-semibold">{sub.name}</h2>
              </div>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium uppercase text-muted">{t("fieldRole")}</dt>
                  <dd className="mt-1 font-medium">{isEn ? sub.roleEn : sub.roleFr}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase text-muted">{t("fieldData")}</dt>
                  <dd className="mt-1 font-medium">
                    {isEn ? sub.dataSharedEn : sub.dataSharedFr}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase text-muted">{t("fieldRegion")}</dt>
                  <dd className="mt-1 font-medium">{renderField(sub.region)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium uppercase text-muted">{t("fieldRetention")}</dt>
                  <dd className="mt-1 font-medium">{renderField(sub.retentionPolicy)}</dd>
                </div>
              </dl>
              {sub.policyUrl && (
                <a
                  href={sub.policyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-block text-sm font-medium underline decoration-2"
                >
                  {t("readPolicy")} →
                </a>
              )}
            </article>
          ))}
        </div>
      )}

      <p className="mt-8 text-xs font-medium leading-relaxed text-muted">{t("footnote")}</p>
    </div>
  );
}

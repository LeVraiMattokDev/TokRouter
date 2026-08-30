import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "supportProject" });
  return { title: `${t("title")} — TokRouter`, description: t("subtitle") };
}

export default async function SupportProjectPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("supportProject");

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-16 sm:px-6">
      <span className="nb-tag bg-yellow mb-4 inline-block">{t("badge")}</span>
      <h1 className="text-4xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-4 text-muted font-medium leading-relaxed">{t("subtitle")}</p>

      <div className="nb-card p-6 mt-8 space-y-3 text-sm font-medium leading-relaxed">
        <p>{t("body1")}</p>
        <p>{t("body2")}</p>
      </div>

      <div className="nb-card p-6 mt-6 bg-yellow flex flex-col items-center text-center gap-4">
        <p className="font-medium">{t("coffeeIntro")}</p>
        <a
          href="https://www.buymeacoffee.com/matt0k"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Image
            src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png"
            alt="Buy Me A Coffee"
            width={150}
            height={42}
            className="border border-ink rounded-md"
          />
        </a>
        <p className="text-xs font-medium">
          {t("discordCreditsNote", { discord: "discord.gg/vGpck9UnGm" })}
        </p>
      </div>
    </div>
  );
}

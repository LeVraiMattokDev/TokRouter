import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export async function Footer({ locale }: { locale: string }) {
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "footer" });

  return (
    <footer className="border-t-2 border-ink bg-card mt-auto global-footer">
      <div className="max-w-6xl mx-auto px-4 py-8 sm:px-6 space-y-4">
        <nav className="flex flex-wrap gap-4 text-sm font-bold">
          <Link href="/docs" className="hover:bg-yellow px-1 transition-colors">
            {t("documentation")}
          </Link>
          <Link href="/pricing" className="hover:bg-yellow px-1 transition-colors">
            {t("pricing")}
          </Link>
          <Link href="/status" className="hover:bg-yellow px-1 transition-colors">
            {t("status")}
          </Link>
          <Link href="/changelog" className="hover:bg-yellow px-1 transition-colors">
            {t("changelog")}
          </Link>
          <Link href="/about" className="hover:bg-yellow px-1 transition-colors">
            {t("about")}
          </Link>
          <Link href="/discord" className="hover:bg-yellow px-1 transition-colors">
            {t("support")}
          </Link>
          <Link href="/support-the-project" className="hover:bg-yellow px-1 transition-colors">
            {t("sponsor")}
          </Link>
        </nav>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <nav className="flex flex-wrap gap-4 text-sm font-bold text-muted">
            <Link href="/legal/terms" className="hover:bg-yellow hover:text-ink px-1 transition-colors">
              {t("terms")}
            </Link>
            <Link href="/legal/sale" className="hover:bg-yellow hover:text-ink px-1 transition-colors">
              {t("sale")}
            </Link>
            <Link href="/legal/privacy" className="hover:bg-yellow hover:text-ink px-1 transition-colors">
              {t("privacy")}
            </Link>
            <Link href="/providers" className="hover:bg-yellow hover:text-ink px-1 transition-colors">
              {t("providers")}
            </Link>
            <a href="mailto:contact@mattok.ch" className="hover:bg-yellow hover:text-ink px-1 transition-colors">
              {t("contact")}
            </a>
          </nav>
          <p className="text-sm font-bold text-muted">{t("copyright")}</p>
        </div>
      </div>
    </footer>
  );
}

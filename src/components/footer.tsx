import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export async function Footer({ locale }: { locale: string }) {
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "footer" });

  return (
    <footer className="border-t-2 border-ink bg-card mt-auto global-footer">
      <div className="max-w-6xl mx-auto px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
          <p className="text-sm font-bold">
            {t.rich("supportMessage", {
              discord: (chunks) => (
                <span className="nb-tag bg-yellow px-1.5 py-0.5">{chunks}</span>
              ),
            })}
          </p>
          <a
            href="https://www.buymeacoffee.com/matt0k"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0"
          >
            <img
              src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png"
              alt="Buy Me A Coffee"
              className="h-[42px] w-auto"
            />
          </a>
        </div>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          {/* Legal links */}
          <nav className="flex flex-wrap gap-4 text-sm font-bold">
            <Link href="/docs" className="hover:bg-yellow px-1 transition-colors">
              {t("documentation")}
            </Link>
            <Link href="/discord" className="hover:bg-yellow px-1 transition-colors">
              {t("support")}
            </Link>
            <span className="text-muted font-bold">{t("legal")}</span>
            <Link
              href="/legal/terms"
              className="hover:bg-yellow px-1 transition-colors"
            >
              {t("terms")}
            </Link>
            <Link
              href="/legal/sale"
              className="hover:bg-yellow px-1 transition-colors"
            >
              {t("sale")}
            </Link>
            <Link
              href="/legal/privacy"
              className="hover:bg-yellow px-1 transition-colors"
            >
              {t("privacy")}
            </Link>
          </nav>

          {/* Copyright */}
          <p className="text-sm font-bold text-muted">{t("copyright")}</p>
        </div>
      </div>
    </footer>
  );
}

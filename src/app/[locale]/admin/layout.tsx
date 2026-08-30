import type { Metadata } from "next";
import {
  getLocale,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  setRequestLocale(locale);
  const session = await getSession();
  if (!session || session.user.role !== "admin") {
    redirect({ href: "/chat", locale });
  }

  const t = await getTranslations("admin");

  const tabs = [
    ["/admin", t("dashboard")],
    ["/admin/users", t("users")],
    ["/admin/models", t("models")],
    ["/admin/providers", t("providers")],
    ["/admin/pinllm-entitlements", "PinLLM"],
    ["/admin/pinllm-updates", "PinLLM · Updates"],
    ["/admin/docs", t("documentation")],
    ["/admin/plans", t("plans")],
    ["/admin/claim-codes", t("claimCodes")],
    ["/admin/settings", t("settings")],
  ] as const;

  return (
    <div className="min-h-screen max-w-7xl mx-auto px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 mb-6 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-black sm:text-3xl">
          <span className="nb-tag bg-green px-2 inline-block">
            {t("title")}
          </span>
        </h1>
        <Link href="/chat" className="nb-btn bg-blue">
          ← Chat
        </Link>
      </div>
      <nav className="-mx-4 mb-8 flex gap-2 overflow-x-auto px-4 pb-2 text-sm sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {tabs.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="nb-btn shrink-0 py-1.5 hover:bg-green"
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

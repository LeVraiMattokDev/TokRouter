import type { Metadata } from "next";
import {
  getLocale,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/session";
import { AdminTabs } from "@/components/admin/admin-tabs";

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
    ["/admin/changelog", "Changelog"],
    ["/admin/subprocessors", "Sous-traitants"],
    ["/admin/plans", t("plans")],
    ["/admin/teams", t("teams")],
    ["/admin/claim-codes", t("claimCodes")],
    ["/admin/settings", t("settings")],
    ["/admin/maintenance", "Maintenance"],
  ] as const;

  return (
    <div className="min-h-screen max-w-7xl mx-auto px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 mb-6 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-semibold sm:text-3xl">{t("title")}</h1>
        <Link href="/chat" className="nb-btn bg-blue">
          ← Chat
        </Link>
      </div>
      <AdminTabs tabs={tabs} />
      {children}
    </div>
  );
}

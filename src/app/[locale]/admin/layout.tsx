import {
  getLocale,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/session";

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
    ["/admin/plans", t("plans")],
    ["/admin/settings", t("settings")],
  ] as const;

  return (
    <div className="min-h-screen max-w-5xl mx-auto px-6 py-10">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-black">
          <span className="bg-green px-2 border-2 border-ink rounded-md inline-block">
            {t("title")}
          </span>
        </h1>
        <Link href="/chat" className="nb-btn bg-blue">
          ← Chat
        </Link>
      </div>
      <nav className="flex flex-wrap gap-2 mb-8 text-sm">
        {tabs.map(([href, label]) => (
          <Link key={href} href={href} className="nb-btn py-1.5 hover:bg-green">
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

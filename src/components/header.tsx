import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/session";
import { AccountDropdown } from "@/components/account-dropdown";

export async function Header({ locale }: { locale: string }) {
  setRequestLocale(locale);
  const tLanding = await getTranslations({ locale, namespace: "landing" });
  const tNav = await getTranslations({ locale, namespace: "nav" });
  const session = await getSession();

  return (
    <header className="border-b-2 border-ink bg-card global-header">
      <div className="flex flex-col gap-3 px-4 py-4 max-w-6xl mx-auto w-full sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 text-3xl font-black tracking-tight leading-none hover:-rotate-1 sm:text-4xl"
          aria-label="TokRouter"
        >
          <Image src="/logo.svg" alt="" width={36} height={36} className="shrink-0" />
          Tok<span className="bg-yellow px-1">Router</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-3 text-sm font-bold sm:justify-end">
          <Link href="/" className="hover:bg-yellow px-1">
            {tNav("home")}
          </Link>
          <Link href="/subscribe" className="hover:bg-yellow px-1">
            {tNav("pricing")}
          </Link>
          <Link href="/models" className="hover:bg-yellow px-1">
            {tNav("models")}
          </Link>
          <Link href="/docs" className="hover:bg-yellow px-1">
            {tNav("documentation")}
          </Link>
          <Link href="/discord" className="hover:bg-yellow px-1">
            {tNav("support")}
          </Link>
          <Link href="/chat" className="nb-btn bg-blue text-ink">
            {tNav("chat")}
          </Link>
          {session ? (
            <AccountDropdown
              isAdmin={session.user.role === "admin"}
              translations={{
                account: tNav("account"),
                settings: tNav("settings"),
                admin: tNav("admin"),
                logout: tNav("logout"),
              }}
            />
          ) : (
            <>
              <Link href="/login" className="hover:bg-yellow px-1">
                {tNav("login")}
              </Link>
              <Link href="/register" className="nb-btn bg-yellow">
                {tLanding("cta")}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/session";
import { AccountDropdown } from "@/components/account-dropdown";
import { LocaleSwitch } from "@/components/locale-switch";
import { GITHUB_URL } from "@/lib/product-marketing";
import { SiteNavigation } from "@/components/site-navigation";

export async function Header({ locale }: { locale: string }) {
  setRequestLocale(locale);
  const tNav = await getTranslations({ locale, namespace: "nav" });
  const session = await getSession();
  const fr = locale === "fr";

  const productLinks = [
    ["/pinllm", "PinLLM", fr ? "Espace IA universel" : "Universal AI workspace"],
    ["/tokrouter", "TokRouter", fr ? "Routage et API" : "Routing and API"],
    ["/pincode", "PinCode", fr ? "Agent de développement" : "Development agent"],
  ] as const;
  const solutionLinks = [
    ["/developers", fr ? "Développeurs" : "Developers"],
    ["/teams", fr ? "Équipes" : "Teams"],
    ["/local-ai", "Local AI"],
  ] as const;
  const developerLinks = [
    ["/docs", fr ? "Documentation" : "Documentation"],
    ["/developers#api", "API"],
    ["/developers#mcp", "MCP"],
  ] as const;

  return (
    <header className="global-header ecosystem-header">
      <div className="ecosystem-nav-shell">
        <Link href="/" className="ecosystem-brand" aria-label="TokRouter home">
          <span className="brand-mark"><Image src="/logo.svg" alt="" width={38} height={38} priority /></span>
          <span>Tok<strong>Router</strong></span>
          <small>by PinStudio</small>
        </Link>

        <SiteNavigation
          productLinks={productLinks}
          solutionLinks={solutionLinks}
          developerLinks={developerLinks}
          pricingLabel={fr ? "Tarifs" : "Pricing"}
          githubUrl={GITHUB_URL}
          showAuthLinks={!session}
          mobileLabels={{
            navigation: fr ? "Navigation principale" : "Main navigation",
            products: fr ? "Produits" : "Products",
            solutions: "Solutions",
            developers: fr ? "Développeurs" : "Developers",
            open: fr ? "Ouvrir le menu" : "Open menu",
            close: fr ? "Fermer le menu" : "Close menu",
            login: tNav("login"),
            register: fr ? "Créer un compte" : "Create account",
            external: fr ? "Ouvre un nouvel onglet" : "Opens in a new tab",
          }}
        />

        <div className="nav-actions">
          <LocaleSwitch locale={locale} />
          <Link href={session ? "/chat" : "/register"} className="nb-btn bg-blue primary-nav-cta">{session ? (fr ? "Ouvrir le chat" : "Open chat") : (fr ? "Chat, compte requis" : "Chat, account required")}</Link>
          {session ? (
            <AccountDropdown isAdmin={session.user.role === "admin"} translations={{ account: tNav("account"), settings: tNav("settings"), admin: tNav("admin"), logout: tNav("logout") }} />
          ) : (
            <Link href="/login" className="login-link">{tNav("login")}</Link>
          )}
        </div>
      </div>
    </header>
  );
}

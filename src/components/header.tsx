import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/session";
import { AccountDropdown } from "@/components/account-dropdown";
import { ThemeToggle } from "@/components/theme-toggle";
import { GITHUB_URL } from "@/lib/product-marketing";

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

        <nav className="desktop-product-nav" aria-label={fr ? "Navigation principale" : "Main navigation"}>
          <details className="nav-popover">
            <summary>{fr ? "Produits" : "Products"}<span aria-hidden="true">⌄</span></summary>
            <div className="nav-popover-panel nav-product-grid">
              {productLinks.map(([href, label, description]) => (
                <Link href={href} key={href}><strong>{label}</strong><span>{description}</span></Link>
              ))}
            </div>
          </details>
          <details className="nav-popover">
            <summary>Solutions<span aria-hidden="true">⌄</span></summary>
            <div className="nav-popover-panel">
              {solutionLinks.map(([href, label]) => <Link href={href} key={href}>{label}</Link>)}
            </div>
          </details>
          <details className="nav-popover">
            <summary>Developers<span aria-hidden="true">⌄</span></summary>
            <div className="nav-popover-panel">
              {developerLinks.map(([href, label]) => <Link href={href} key={href}>{label}</Link>)}
            </div>
          </details>
          <Link href="/pricing" className="nav-direct-link">Pricing</Link>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="nav-direct-link">GitHub<span className="sr-only"> opens in a new tab</span></a>
        </nav>

        <div className="nav-actions">
          <Link href="/" locale={locale === "fr" ? "en" : "fr"} className="locale-switch" aria-label={fr ? "Switch to English" : "Passer en français"}>{fr ? "EN" : "FR"}</Link>
          <ThemeToggle label={fr ? "Changer de thème" : "Toggle theme"} />
          <Link href="/chat" className="nb-btn bg-blue primary-nav-cta">{fr ? "Essayer le chat" : "Try the chat"}</Link>
          {session ? (
            <AccountDropdown isAdmin={session.user.role === "admin"} translations={{ account: tNav("account"), settings: tNav("settings"), admin: tNav("admin"), logout: tNav("logout") }} />
          ) : (
            <Link href="/login" className="login-link">{tNav("login")}</Link>
          )}
          <details className="mobile-nav">
            <summary aria-label={fr ? "Ouvrir le menu" : "Open menu"}>Menu</summary>
            <div>
              {[...productLinks.map(([href, label]) => [href, label] as const), ...solutionLinks, ...developerLinks, ["/pricing", "Pricing"] as const].map(([href, label]) => <Link href={href} key={`${href}-${label}`}>{label}</Link>)}
              <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub ↗</a>
              {!session && <Link href="/register" className="bg-yellow">{fr ? "Créer un compte" : "Create account"}</Link>}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

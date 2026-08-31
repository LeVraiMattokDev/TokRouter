import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/session";
import { getTeamMembership } from "@/lib/teams";
import { AccountDropdown } from "@/components/account-dropdown";
import { LocaleSwitch } from "@/components/locale-switch";
import { SiteNavigation } from "@/components/site-navigation";

export async function Header({ locale }: { locale: string }) {
  setRequestLocale(locale);
  const tNav = await getTranslations({ locale, namespace: "nav" });
  const session = await getSession();
  const fr = locale === "fr";

  // L'entrée « Équipe » n'apparaît que s'il y en a une : sinon le lien mènerait
  // à l'écran de candidature, ce qui n'est pas ce qu'on attend d'un raccourci.
  const membership = session ? await getTeamMembership(session.user.id) : null;

  // Un seul menu déroulant, deux liens directs. Les pages Équipes, Local AI
  // et les ancres API/MCP restent atteignables depuis le pied de page et
  // depuis /developers : les empiler ici saturait la barre sans que personne
  // n'ouvre jamais le troisième menu.
  const productLinks = [
    ["/pinllm", "PinLLM", fr ? "Espace IA universel" : "Universal AI workspace"],
    ["/tokrouter", "TokRouter", fr ? "Routage et API" : "Routing and API"],
    ["/pincode", "PinCode", fr ? "Agent de développement" : "Development agent"],
  ] as const;
  const directLinks = [
    ["/pricing", fr ? "Tarifs" : "Pricing"],
    ["/docs", "Documentation"],
  ] as const;

  return (
    <header className="global-header ecosystem-header">
      <div className="ecosystem-nav-shell">
        <Link href="/" className="ecosystem-brand" aria-label="TokRouter home">
          <span className="brand-mark"><Image src="/logo.svg" alt="" width={34} height={34} priority /></span>
          <span>Tok<strong>Router</strong></span>
        </Link>

        <SiteNavigation
          productLinks={productLinks}
          directLinks={directLinks}
          showAuthLinks={!session}
          mobileLabels={{
            navigation: fr ? "Navigation principale" : "Main navigation",
            products: fr ? "Produits" : "Products",
            open: fr ? "Ouvrir le menu" : "Open menu",
            close: fr ? "Fermer le menu" : "Close menu",
            login: tNav("login"),
            register: fr ? "Créer un compte" : "Create account",
          }}
        />

        <div className="nav-actions">
          <LocaleSwitch locale={locale} />
          {session ? (
            <>
              <Link href="/chat" className="nb-btn bg-blue primary-nav-cta">{fr ? "Ouvrir le chat" : "Open chat"}</Link>
              <AccountDropdown isAdmin={session.user.role === "admin"} teamName={membership?.teamName ?? null} translations={{ account: tNav("account"), settings: tNav("settings"), admin: tNav("admin"), logout: tNav("logout"), team: tNav("team") }} />
            </>
          ) : (
            <>
              <Link href="/login" className="login-link">{tNav("login")}</Link>
              <Link href="/register" className="nb-btn bg-blue primary-nav-cta">{fr ? "Créer un compte" : "Create account"}</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

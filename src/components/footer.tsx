import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { GITHUB_URL } from "@/lib/product-marketing";

export function Footer({ locale }: { locale: string }) {
  setRequestLocale(locale);
  const fr = locale === "fr";
  const groups = [
    {
      title: fr ? "Produits" : "Products",
      links: [["/pinllm", "PinLLM"], ["/tokrouter", "TokRouter"], ["/pincode", "PinCode"], ["/models", fr ? "Modèles" : "Models"]],
    },
    {
      title: fr ? "Développeurs" : "Developers",
      links: [["/developers", fr ? "Vue développeur" : "Developer overview"], ["/docs", "Documentation"], ["/developers#api", "API"], ["/developers#mcp", "MCP"]],
    },
    {
      title: fr ? "Entreprise" : "Company",
      links: [["/pricing", fr ? "Tarifs" : "Pricing"], ["/teams", fr ? "Équipes" : "Teams"], ["/about", fr ? "À propos" : "About"], ["/changelog", fr ? "Journal des versions" : "Changelog"], ["/status", fr ? "Statut" : "Status"]],
    },
    {
      title: fr ? "Confiance" : "Trust",
      links: [["/legal/privacy", fr ? "Confidentialité" : "Privacy"], ["/legal/terms", fr ? "Conditions" : "Terms"], ["/legal/sale", fr ? "Vente" : "Sale terms"], ["/providers", fr ? "Sous-traitants" : "Subprocessors"]],
    },
  ] as const;

  return (
    <footer className="global-footer ecosystem-footer">
      <div className="footer-shell">
        <div className="footer-brand-block">
          <Link href="/" className="ecosystem-brand">
            <span className="brand-mark"><Image src="/logo.svg" alt="" width={36} height={36} /></span>
            <span>Tok<strong>Router</strong></span>
          </Link>
          <p>{fr ? "La couche d’intelligence de l’écosystème PinLLM." : "The intelligence layer powering the PinLLM ecosystem."}</p>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="text-link">GitHub ↗</a>
        </div>
        <nav className="footer-nav" aria-label={fr ? "Navigation du pied de page" : "Footer navigation"}>
          {groups.map((group) => (
            <div key={group.title}><h2>{group.title}</h2>{group.links.map(([href, label]) => <Link href={href} key={href}>{label}</Link>)}</div>
          ))}
        </nav>
      </div>
      <div className="footer-legal-row">
        <p>© 2026 PinStudio. TokRouter + PinLLM.</p>
        <p>{fr ? "Un espace de travail, plusieurs modèles." : "One workspace, multiple models."}</p>
        <a href="mailto:contact@mattok.ch">contact@mattok.ch</a>
      </div>
    </footer>
  );
}

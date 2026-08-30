import Image from "next/image";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { GITHUB_URL } from "@/lib/product-marketing";
import { ExternalLinkIcon } from "@/components/external-link-icon";

export function Footer({ locale }: { locale: string }) {
  setRequestLocale(locale);
  const fr = locale === "fr";
  const groups = [
    {
      title: fr ? "Produits" : "Products",
      links: [["/pinllm", "PinLLM"], ["/tokrouter", "TokRouter"], ["/pincode", "PinCode"], ["/models", fr ? "Modèles" : "Models"]],
    },
    {
      title: fr ? "Ressources" : "Resources",
      links: [["/developers", fr ? "Développeurs" : "Developers"], ["/docs", "Documentation"], ["/pricing", fr ? "Tarifs" : "Pricing"], ["/status", fr ? "Statut" : "Status"]],
    },
    {
      title: fr ? "Confiance" : "Trust",
      links: [["/about", fr ? "À propos" : "About"], ["/providers", fr ? "Sous-traitants" : "Subprocessors"], ["/legal/privacy", fr ? "Confidentialité" : "Privacy"], ["/legal/terms", fr ? "Conditions" : "Terms"], ["/legal/sale", fr ? "Vente" : "Sale terms"]],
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
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="text-link external-link">GitHub <ExternalLinkIcon title={fr ? "Ouvre un nouvel onglet" : "Opens in a new tab"} /></a>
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

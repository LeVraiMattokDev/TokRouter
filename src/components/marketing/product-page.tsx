import type { ReactNode } from "react";
import type { ProductStatus } from "@/lib/product-marketing";
import { Link } from "@/i18n/navigation";
import { StatusPill } from "./status-pill";

export function ProductPageHero({
  eyebrow,
  title,
  description,
  status,
  locale,
  primary,
  secondary,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  status: ProductStatus;
  locale: string;
  primary: { href: string; label: string; event?: string };
  secondary?: { href: string; label: string };
  children?: ReactNode;
}) {
  return (
    <section className="product-page-hero">
      <div className="product-page-copy">
        <div className="section-kicker-row"><span className="eyebrow">{eyebrow}</span><StatusPill status={status} locale={locale} /></div>
        <h1>{title}</h1>
        <p>{description}</p>
        <div className="hero-actions">
          <Link href={primary.href} className="nb-btn nb-btn-lg bg-yellow" data-event={primary.event}>{primary.label} →</Link>
          {secondary && <Link href={secondary.href} className="nb-btn nb-btn-lg bg-card">{secondary.label} →</Link>}
        </div>
      </div>
      {children && <div className="product-page-visual">{children}</div>}
    </section>
  );
}

export type Capability = {
  name: string;
  description: string;
  status: ProductStatus;
  note?: string;
};

export function CapabilityGrid({
  title,
  intro,
  capabilities,
  locale,
  id,
}: {
  title: string;
  intro?: string;
  capabilities: readonly Capability[];
  locale: string;
  id?: string;
}) {
  return (
    <section id={id} className="marketing-section capability-section">
      <div className="centered-section-copy"><h2>{title}</h2>{intro && <p>{intro}</p>}</div>
      <div className="capability-grid">
        {capabilities.map((capability) => (
          <article key={capability.name}>
            <header><h3>{capability.name}</h3><StatusPill status={capability.status} locale={locale} /></header>
            <p>{capability.description}</p>
            {capability.note && <small>{capability.note}</small>}
          </article>
        ))}
      </div>
    </section>
  );
}

export function StatusLegend({ locale }: { locale: string }) {
  const fr = locale === "fr";
  return (
    <div className="status-legend">
      <div><StatusPill status="available" locale={locale} /><p>{fr ? "Présent dans l’implémentation actuelle." : "Present in the current implementation."}</p></div>
      <div><StatusPill status="beta" locale={locale} /><p>{fr ? "Implémenté partiellement ou en aperçu développeur." : "Partially implemented or in developer preview."}</p></div>
      <div><StatusPill status="coming-soon" locale={locale} /><p>{fr ? "Vision produit, pas encore disponible." : "Product vision, not currently available."}</p></div>
    </div>
  );
}


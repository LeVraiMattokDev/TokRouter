import type { ReactNode } from "react";
import type { ProductStatus } from "@/lib/product-marketing";
import { StatusPill } from "./status-pill";

export function MarketingSection({
  id,
  kicker,
  title,
  description,
  status,
  locale,
  children,
  reverse = false,
  className = "",
}: {
  id?: string;
  kicker: string;
  title: string;
  description?: ReactNode;
  status?: ProductStatus;
  locale: string;
  children?: ReactNode;
  reverse?: boolean;
  className?: string;
}) {
  return (
    <section id={id} className={`marketing-section product-section ${reverse ? "product-section-reverse" : ""} ${className}`.trim()}>
      <div className="section-copy">
        <div className="section-kicker-row">
          <span className="eyebrow">{kicker}</span>
          {status && <StatusPill status={status} locale={locale} />}
        </div>
        <h2>{title}</h2>
        {description && <div className="section-description">{description}</div>}
      </div>
      {children && <div className="section-visual">{children}</div>}
    </section>
  );
}

export function QuoteLine({ children }: { children: ReactNode }) {
  return <p className="quote-line">{children}</p>;
}

export function FeatureList({ items }: { items: readonly string[] }) {
  return (
    <ul className="feature-list">
      {items.map((item) => (
        <li key={item}><span aria-hidden="true">↳</span>{item}</li>
      ))}
    </ul>
  );
}


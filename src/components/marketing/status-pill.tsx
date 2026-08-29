import type { ProductStatus } from "@/lib/product-marketing";

const labels = {
  en: {
    available: "Available",
    beta: "Beta",
    "coming-soon": "Coming Soon",
  },
  fr: {
    available: "Disponible",
    beta: "Bêta",
    "coming-soon": "À venir",
  },
} as const;

export function StatusPill({
  status,
  locale = "en",
  className = "",
}: {
  status: ProductStatus;
  locale?: string;
  className?: string;
}) {
  const language = locale === "fr" ? "fr" : "en";

  return (
    <span className={`status-pill status-${status} ${className}`.trim()}>
      <span aria-hidden="true" className="status-dot" />
      {labels[language][status]}
    </span>
  );
}


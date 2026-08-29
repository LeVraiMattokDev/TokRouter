import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { CapabilityGrid, ProductPageHero, type Capability } from "@/components/marketing/product-page";
import { TeamVisual } from "@/components/marketing/product-visuals";
import { PRODUCT_STATUS } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: "PinLLM for Teams", description: locale === "fr" ? "Workspaces partagés, budgets centralisés, rôles, permissions et analytics pour les équipes PinLLM. Fonctions à venir." : "Shared workspaces, centralized budgets, roles, permissions, and analytics for PinLLM teams. Coming soon.", alternates: { canonical: locale === "fr" ? "/teams" : `/${locale}/teams` }, openGraph: { title: "PinLLM for Teams", description: "Shared workspaces, budgets, roles, and model controls. Coming soon.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] }, twitter: { card: "summary_large_image", title: "PinLLM for Teams", description: "Shared workspaces, budgets, roles, and model controls.", images: ["/og.png"] } };
}

export default async function TeamsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const capabilities: Capability[] = ["Shared workspaces", "Roles", "Centralized budgets", "Model permissions", "Shared MCP", "Shared Skills", "Team analytics", "Audit logs"].map((name) => ({ name, status: PRODUCT_STATUS.teams, description: fr ? "Prévu dans l’offre PinLLM Team. Cette fonction n’est pas encore présente dans l’application." : "Planned for PinLLM Team. This capability is not present in the application yet." }));
  return <main className="marketing-page product-detail-page"><ProductPageHero eyebrow="PinLLM Team" title={fr ? "Un espace multi-modèle pour toute l’équipe." : "A multi-model workspace for the whole team."} description={fr ? "Centralisez budgets, permissions, contexte et outils sans prétendre que les fonctions sont déjà disponibles. PinLLM Team est une offre envisagée, sans checkout actif." : "Centralize budgets, permissions, context, and tools without pretending the capabilities are already available. PinLLM Team is a planned offer with no active checkout."} status="coming-soon" locale={locale} primary={{ href: "mailto:contact@mattok.ch?subject=PinLLM%20Team", label: fr ? "Nous contacter" : "Contact us" }} secondary={{ href: "/pricing", label: "Pricing" }}><TeamVisual locale={locale} /></ProductPageHero><CapabilityGrid title={fr ? "La vision équipe." : "The team vision."} intro={fr ? "Toutes les fonctions ci-dessous sont à venir." : "All capabilities below are coming soon."} capabilities={capabilities} locale={locale} /></main>;
}

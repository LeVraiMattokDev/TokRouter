import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { ProductPageHero } from "@/components/marketing/product-page";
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
  return <main className="marketing-page product-detail-page"><ProductPageHero eyebrow="PinLLM Team" title={fr ? "Un espace multi-modèle pour toute l’équipe." : "A multi-model workspace for the whole team."} description={fr ? "PinLLM Team est une offre envisagée, sans checkout actif. La feuille de route regroupe les workspaces partagés, les rôles, les budgets, les permissions de modèles, MCP, Skills, les analyses d’équipe et les journaux d’audit. Aucune de ces fonctions n’est présentée comme disponible aujourd’hui." : "PinLLM Team is a planned offer with no active checkout. Its roadmap groups shared workspaces, roles, budgets, model permissions, MCP, Skills, team analytics, and audit logs. None of these capabilities is presented as available today."} status={PRODUCT_STATUS.teams} locale={locale} primary={{ href: "mailto:contact@mattok.ch?subject=PinLLM%20Team", label: fr ? "Contacter Mathys" : "Contact Mathys" }}><TeamVisual locale={locale} /></ProductPageHero></main>;
}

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
  return <main className="marketing-page product-detail-page"><ProductPageHero eyebrow="PinLLM Team" title={fr ? "Un espace multi-modèle pour toute l’équipe." : "A multi-model workspace for the whole team."} description={fr ? "Créez une équipe, invitez par lien, partagez une cagnotte de crédits et fixez un plafond mensuel par membre. Les rôles et le journal d’audit sont en place, la facturation se fait au siège. Les espaces de travail partagés, les permissions de modèles et les analyses d’équipe dans l’application PinLLM restent à venir." : "Create a team, invite by link, share one credit pool and set a monthly cap per member. Roles and the audit log are in place, and billing is per seat. Shared workspaces, model permissions and team analytics inside the PinLLM app are still to come."} status={PRODUCT_STATUS.teams} locale={locale} primary={{ href: "/teams/manage", label: fr ? "Créer une équipe" : "Create a team" }} secondary={{ href: "/pricing", label: fr ? "Voir les tarifs" : "See pricing" }}><TeamVisual locale={locale} /></ProductPageHero></main>;
}

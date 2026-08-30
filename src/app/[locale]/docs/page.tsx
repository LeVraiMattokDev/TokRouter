import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDocumentationFiles } from "@/lib/documentation";
import { StatusPill } from "@/components/marketing/status-pill";
import type { ProductStatus } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: "Documentation",
    description: "Guides for PinLLM, TokRouter APIs, providers, PinCode, MCP, Skills, local models, budgets, teams, and privacy.",
    alternates: { canonical: locale === "fr" ? "/docs" : `/${locale}/docs` },
    openGraph: { title: "TokRouter + PinLLM Documentation", description: "Current guides and clearly labeled product concepts.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] },
    twitter: { card: "summary_large_image", title: "TokRouter + PinLLM Documentation", description: "Current guides and clearly labeled product concepts.", images: ["/og.png"] },
  };
}

export default async function DocumentationIndexPage() {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("docs");
  const fr = locale === "fr";
  const published = (await getDocumentationFiles()).filter((page) => page.published);
  const localizedPages = published.filter((page) => page.locale === locale);
  const usingFallback = localizedPages.length === 0 && locale !== "fr";
  const pages = usingFallback ? published.filter((page) => page.locale === "fr") : localizedPages;
  const sections: Array<{ title: string; href: string; description: string; status: ProductStatus }> = [
    { title: fr ? "Démarrage" : "Getting Started", href: pages[0] ? `/docs/${pages[0].slug}` : "/chat", description: fr ? "Créer un compte, choisir un modèle et envoyer un premier message." : "Create an account, choose a model, and send your first message.", status: "available" },
    { title: "PinLLM", href: "/pinllm", description: fr ? "Chat, contexte, comparaison, workspaces et confidentialité." : "Chat, context, comparison, workspaces, and privacy.", status: "beta" },
    { title: "TokRouter", href: "/tokrouter", description: fr ? "Passerelle, catalogue, coûts, capacités et observabilité." : "Gateway, catalog, costs, capabilities, and observability.", status: "available" },
    { title: "Providers", href: "/providers", description: fr ? "Sous-traitants et fournisseurs configurés." : "Configured providers and subprocessors.", status: "available" },
    { title: "Routing", href: "/tokrouter#routing", description: fr ? "Profils, politiques, qualité et fallback prévus." : "Planned profiles, policies, quality, and fallback.", status: "coming-soon" },
    { title: "PinCode", href: "/pincode", description: fr ? "Agent CLI, outils, permissions, sessions et sous-agents." : "CLI agent, tools, permissions, sessions, and subagents.", status: "beta" },
    { title: "Context Vault", href: "/pinllm#context", description: fr ? "Contexte portable, Debugger et compression." : "Portable context, Debugger, and compression.", status: "coming-soon" },
    { title: "MCP", href: "/developers#mcp", description: fr ? "Configuration CLI bêta et intégrations PinLLM prévues." : "Beta CLI configuration and planned PinLLM integrations.", status: "beta" },
    { title: "Skills", href: "/pincode", description: fr ? "Instructions et outils réutilisables entre modèles." : "Instructions and tools reusable across models.", status: "beta" },
    { title: fr ? "Modèles locaux" : "Local Models", href: "/local-ai", description: "Ollama, LM Studio, llama.cpp, vLLM.", status: "coming-soon" },
    { title: "Budgets", href: "/pinllm", description: fr ? "Limites mensuelles et routage sensible au coût." : "Monthly limits and cost-aware routing.", status: "coming-soon" },
    { title: "Teams", href: "/teams", description: fr ? "Workspaces, rôles, permissions et audits." : "Workspaces, roles, permissions, and audits.", status: "coming-soon" },
    { title: "Privacy", href: "/legal/privacy", description: fr ? "Flux des données, conservation et sous-traitants." : "Data flows, retention, and subprocessors.", status: "available" },
    { title: "API", href: "/developers#api", description: fr ? "Endpoints OpenAI et Anthropic réellement disponibles." : "Currently available OpenAI and Anthropic endpoints.", status: "available" },
    { title: fr ? "Droits PinLLM" : "PinLLM Entitlements", href: fr ? "/docs/droits-pinllm" : "/docs/pinllm-entitlements", description: fr ? "Contrat signé Ed25519, mapping commercial, cache hors ligne et rotation des clés." : "Ed25519-signed contract, commercial mapping, offline cache, and key rotation.", status: "available" },
    { title: "FAQ", href: "/pricing", description: fr ? "Tarifs, crédits, disponibilité et limites." : "Pricing, credits, availability, and limitations.", status: "available" },
  ];

  return (
    <main className="marketing-page docs-hub">
      <section className="marketing-section docs-hero"><span className="eyebrow">Documentation</span><h1>{fr ? "Comprendre ce qui existe. Préparer ce qui arrive." : "Understand what exists. Prepare for what comes next."}</h1><p>{fr ? "La documentation distingue les guides opérationnels du produit actuel et les concepts de la roadmap PinLLM." : "Documentation separates operational guides for the current product from PinLLM roadmap concepts."}</p>{usingFallback && <p className="docs-fallback">{t("fallbackNotice")}</p>}</section>

      <section className="marketing-section docs-map"><div className="centered-section-copy"><h2>{fr ? "Explorer par sujet." : "Explore by topic."}</h2></div><nav>{sections.map((section) => <Link href={section.href} key={section.title}><div><h3>{section.title}</h3><StatusPill status={section.status} locale={locale} /></div><p>{section.description}</p><span>{fr ? "Ouvrir" : "Open"} →</span></Link>)}</nav></section>

      <section className="marketing-section docs-current"><div className="centered-section-copy"><span className="eyebrow">Current guides</span><h2>{fr ? "Guides publiés dans le dépôt." : "Guides published in the repository."}</h2></div>{pages.length === 0 ? <div className="empty-commercial-state"><p>{t("empty")}</p></div> : <nav>{pages.map((page) => <Link key={page.slug} href={`/docs/${page.slug}`}><span className="routing-label">{String(page.sortOrder).padStart(2, "0")}</span><h3>{page.title}</h3>{page.summary && <p>{page.summary}</p>}<strong>{t("read")} →</strong></Link>)}</nav>}</section>
    </main>
  );
}

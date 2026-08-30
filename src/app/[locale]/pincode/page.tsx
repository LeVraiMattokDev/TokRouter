import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { CodeSnippet } from "@/components/code-snippet";
import { CapabilityGrid, ProductPageHero, type Capability } from "@/components/marketing/product-page";
import { McpVisual, PinCodeVisual, SkillVisual } from "@/components/marketing/product-visuals";
import { MarketingSection, QuoteLine } from "@/components/marketing/section";
import { PRODUCT_STATUS } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const fr = locale === "fr";
  return {
    title: "PinCode | Provider-agnostic AI coding agent",
    description: fr ? "PinCode est un agent de développement multi-modèle avec outils, permissions, sessions, MCP et Skills, actuellement disponible en aperçu CLI sous le nom TokCode." : "PinCode is a multi-model development agent with tools, permissions, sessions, MCP, and Skills, currently available as a CLI preview named TokCode.",
    alternates: { canonical: locale === "fr" ? "/pincode" : `/${locale}/pincode` },
    openGraph: { title: "PinCode | A development agent for every model", description: "A provider-agnostic development agent powered by TokRouter.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] },
    twitter: { card: "summary_large_image", title: "PinCode", description: "A development agent for every model.", images: ["/og.png"] },
  };
}

export default async function PinCodePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const capabilities: Capability[] = [
    { name: fr ? "Compréhension du dépôt" : "Repository understanding", status: "beta", description: fr ? "Lecture, recherche, glob et injection des instructions AGENTS.md." : "Read, search, glob, and automatic AGENTS.md instruction injection." },
    { name: fr ? "Édition" : "File editing", status: "beta", description: fr ? "Outils Write et Edit soumis aux règles d’autorisation." : "Write and Edit tools governed by permission rules." },
    { name: fr ? "Commandes et tests" : "Commands and tests", status: "beta", description: fr ? "Bash avec demande d’autorisation pour les actions mutantes." : "Bash with permission prompts for mutating actions." },
    { name: fr ? "Revue de diffs" : "Diff review", status: "beta", description: fr ? "Support des diffs et agents de revue personnalisés." : "Diff support and custom review agents." },
    { name: fr ? "Sessions et SSE" : "Sessions and SSE", status: "beta", description: fr ? "Cœur headless, bus d’événements et serveur HTTP/SSE pour clients distants." : "Headless core, event bus, and HTTP/SSE server for remote clients." },
    { name: fr ? "Permissions" : "Permissions", status: "beta", description: fr ? "Autorisation ponctuelle, permanente ou refus pour les outils sensibles." : "One-time, persistent, or rejected permission for sensitive tools." },
    { name: "MCP", status: PRODUCT_STATUS.mcp, description: fr ? "Serveurs stdio et SSE chargés depuis .mcp.json." : "stdio and SSE servers loaded from .mcp.json." },
    { name: "Skills", status: PRODUCT_STATUS.skills, description: fr ? "Skills Markdown chargés dans le registre d’outils." : "Markdown Skills loaded into the tool registry." },
    { name: fr ? "Sous-agents" : "Subagents", status: "beta", description: fr ? "Agents Markdown isolés, invoqués par l’outil Task." : "Isolated Markdown agents invoked through the Task tool." },
    { name: fr ? "Orchestration multi-modèle automatique" : "Automatic multi-model orchestration", status: "coming-soon", description: fr ? "Le CLI permet de choisir modèles et agents, mais n’orchestre pas encore automatiquement un modèle différent pour chaque étape." : "The CLI lets you choose models and agents, but does not yet automatically orchestrate a different model for each step." },
  ];
  const commands = `tokcode auth
tokcode models
tokcode
tokcode run "Review this repository" --model <model-id>
tokcode serve --port 4096`;

  return (
    <main className="marketing-page product-detail-page">
      <ProductPageHero eyebrow="PinCode" title={fr ? "Un agent de développement, quel que soit le modèle." : "A development agent for every model."} description={fr ? "PinCode est le nom du produit. Son aperçu CLI porte encore le nom technique TokCode dans ce dépôt. Le cœur headless, les outils, permissions, sessions, MCP et Skills existent déjà en bêta. L’orchestration automatique multi-modèle reste à venir." : "PinCode is the product name. Its CLI preview still uses the technical name TokCode in this repository. The headless core, tools, permissions, sessions, MCP, and Skills already exist in beta. Automatic multi-model orchestration is still coming soon."} status={PRODUCT_STATUS.pinCode} locale={locale} primary={{ href: "/developers", label: fr ? "Voir les détails développeur" : "View developer details", event: "View PinCode" }} secondary={{ href: "/docs", label: "Documentation" }}>
        <PinCodeVisual locale={locale} />
      </ProductPageHero>

      <CapabilityGrid title={fr ? "Un agent sérieux, avec des limites explicites." : "A serious agent, with explicit limits."} intro={fr ? "La page distingue le moteur déjà présent de l’orchestration commerciale encore en construction." : "This page separates the engine already present from the commercial orchestration still being built."} capabilities={capabilities} locale={locale} />

      <MarketingSection kicker="Workflow" title={fr ? "Planifier, modifier, tester, revoir." : "Plan, edit, test, review."} description={<><p>{fr ? "Le moteur expose des agents build et plan, des outils natifs, un registre d’autorisations et un serveur d’événements. La démo multi-modèle illustre la direction cible." : "The engine exposes build and plan agents, native tools, a permission registry, and an event server. The multi-model demo illustrates the target direction."}</p><QuoteLine>{fr ? "Une tâche. Plusieurs modèles. Orchestrés automatiquement." : "One task. Multiple models. Automatically orchestrated."}</QuoteLine></>} status={PRODUCT_STATUS.pinCode} locale={locale}>
        <PinCodeVisual locale={locale} />
      </MarketingSection>

      <section className="marketing-section developer-section"><div className="developer-section-copy"><span className="eyebrow">CLI preview</span><h2>{fr ? "Les commandes actuelles." : "Current commands."}</h2><p>{fr ? "Le paquet est privé et en version 0.1.0. Ces commandes décrivent le dépôt actuel, pas une distribution publique garantie." : "The package is private and versioned 0.1.0. These commands describe the current repository, not a guaranteed public distribution."}</p></div><CodeSnippet code={commands} copyLabel={fr ? "Copier" : "Copy"} copiedLabel={fr ? "Copié" : "Copied"} failedLabel={fr ? "Copie impossible" : "Copy unavailable"} /></section>

      <MarketingSection kicker="MCP" title={fr ? "Ajoutez les outils de votre environnement." : "Add the tools from your environment."} description={<p>{fr ? "Les outils MCP rejoignent le même registre que Bash, Read, Write, Edit, Glob, Grep, WebFetch, Task et Skill." : "MCP tools join the same registry as Bash, Read, Write, Edit, Glob, Grep, WebFetch, Task, and Skill."}</p>} status={PRODUCT_STATUS.mcp} locale={locale} reverse><McpVisual locale={locale} /></MarketingSection>
      <MarketingSection kicker="Skills" title={fr ? "Des spécialistes portables entre modèles." : "Specialists portable across models."} description={<p>{fr ? "Un Skill peut regrouper instructions, outils et contexte. L’interface PinLLM et le futur PinStore viendront plus tard." : "A Skill can bundle instructions, tools, and context. The PinLLM interface and future PinStore are coming later."}</p>} status={PRODUCT_STATUS.skills} locale={locale}><SkillVisual locale={locale} /></MarketingSection>
    </main>
  );
}

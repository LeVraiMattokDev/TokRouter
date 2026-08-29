import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { CapabilityGrid, ProductPageHero, StatusLegend, type Capability } from "@/components/marketing/product-page";
import { ArchitectureVisual, CostVisual, QualityVisual } from "@/components/marketing/product-visuals";
import { RoutingVisual } from "@/components/marketing/routing-visual";
import { MarketingSection, QuoteLine } from "@/components/marketing/section";
import { PRODUCT_STATUS } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const fr = locale === "fr";
  return {
    title: "TokRouter | LLM router and multi-provider AI API",
    description: fr ? "TokRouter unifie plusieurs fournisseurs derrière des API compatibles OpenAI et Anthropic, avec catalogue, suivi d’usage et tarification transparente." : "TokRouter unifies multiple providers behind OpenAI and Anthropic-compatible APIs with a model catalog, usage tracking, and transparent pricing.",
    alternates: { canonical: locale === "fr" ? "/tokrouter" : `/${locale}/tokrouter` },
    openGraph: { title: "TokRouter | The intelligence layer", description: "Route, observe, and control access to AI models through one API.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] },
    twitter: { card: "summary_large_image", title: "TokRouter", description: "The intelligence layer powering PinLLM.", images: ["/og.png"] },
  };
}

export default async function TokRouterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const capabilities: Capability[] = [
    { name: "OpenAI-compatible API", status: PRODUCT_STATUS.openAiCompatibility, description: "POST /api/v1/chat/completions, streaming included." },
    { name: "Anthropic compatibility", status: PRODUCT_STATUS.anthropicCompatibility, description: fr ? "API Messages, outils, streaming et comptage de tokens pour les clients Anthropic." : "Messages API, tools, streaming, and token counting for Anthropic clients." },
    { name: "Provider registry", status: PRODUCT_STATUS.providerRegistry, description: fr ? "OpenRouter et fournisseurs compatibles OpenAI configurés par l’administrateur, avec clés chiffrées." : "OpenRouter plus administrator-configured OpenAI-compatible providers with encrypted keys." },
    { name: "Model catalog", status: PRODUCT_STATUS.manualModelSelection, description: fr ? "Modèles activés, alias publics, catégories, contexte, prix et capacités outils/images." : "Enabled models, public aliases, categories, context, prices, and tool/image capabilities." },
    { name: "Usage observability", status: PRODUCT_STATUS.usageAnalytics, description: fr ? "Tokens, coût amont, crédits facturés, source web/API et suivi par modèle." : "Tokens, upstream cost, billed credits, web/API source, and per-model tracking." },
    { name: "Billing ledger", status: "available", description: fr ? "Débits après réponse réussie, mouvements idempotents et historique de crédits." : "Debits after successful responses, idempotent movements, and credit history." },
    { name: "Routing policies", status: PRODUCT_STATUS.autoModel, description: fr ? "Profils Auto, Fast, Balanced, Best, Cheap, Code et Research." : "Auto, Fast, Balanced, Best, Cheap, Code, and Research profiles." },
    { name: "Cost optimization", status: PRODUCT_STATUS.automaticCostOptimization, description: fr ? "Sélection du modèle suffisant le moins cher selon la politique." : "Selection of the least expensive sufficient model under the policy." },
    { name: "Quality target", status: PRODUCT_STATUS.qualityTarget, description: fr ? "Seuil de qualité fondé sur des benchmarks et évaluations configurés." : "Quality threshold based on configured benchmarks and evaluations." },
    { name: "Fallback", status: "coming-soon", description: fr ? "Aucune bascule automatique n’existe actuellement en cas d’erreur fournisseur." : "No automatic provider fallback currently exists on upstream failure." },
    { name: "Budget-aware routing", status: PRODUCT_STATUS.userBudgets, description: fr ? "Prise en compte de plafonds utilisateur dans la sélection." : "Model selection that accounts for user budget limits." },
    { name: "Local / cloud routing", status: PRODUCT_STATUS.localRouting, description: fr ? "Politiques capables de choisir entre exécution locale et fournisseur cloud." : "Policies capable of choosing between local execution and a cloud provider." },
  ];

  return (
    <main className="marketing-page product-detail-page">
      <ProductPageHero eyebrow="TokRouter" title={fr ? "La couche d’intelligence pour chaque requête IA." : "The intelligence layer for every AI request."} description={fr ? "TokRouter fonctionne déjà comme passerelle multi-fournisseurs avec API compatibles, catalogue, usage et facturation. Le routage automatique, l’optimisation et les politiques avancées constituent la prochaine couche." : "TokRouter already works as a multi-provider gateway with compatible APIs, a catalog, usage tracking, and billing. Automatic routing, optimization, and advanced policies are the next layer."} status="available" locale={locale} primary={{ href: "/developers", label: fr ? "Explorer l’API" : "Explore the API", event: "View TokRouter" }} secondary={{ href: "/models", label: fr ? "Voir les modèles" : "View models" }}>
        <RoutingVisual compact />
      </ProductPageHero>

      <section className="marketing-section status-intro"><div><span className="eyebrow">Current implementation</span><h2>{fr ? "Une base opérationnelle. Une intelligence en construction." : "An operational foundation. An intelligence layer in progress."}</h2></div><StatusLegend locale={locale} /></section>

      <CapabilityGrid title={fr ? "Technologie et politiques." : "Technology and policies."} intro={fr ? "TokRouter peut être utilisé indépendamment de PinLLM via ses API actuelles. Les fonctions de sélection automatique sont clairement séparées de la passerelle disponible." : "TokRouter can be used independently from PinLLM through its current APIs. Automatic selection capabilities are clearly separated from the available gateway."} capabilities={capabilities} locale={locale} />

      <MarketingSection id="routing" kicker="Routing" title={fr ? "Le routage doit être une décision explicable." : "Routing should be an explainable decision."} description={<><p>{fr ? "La cible est une politique qui compare capacités, coût, vitesse et qualité, expose son choix et permet un contrôle par profil." : "The target is a policy that compares capabilities, cost, speed, and quality, exposes its choice, and allows profile-level control."}</p><QuoteLine>{fr ? "Vous choisissez le but. TokRouter choisit le modèle." : "You choose the goal. TokRouter chooses the model."}</QuoteLine></>} status={PRODUCT_STATUS.autoModel} locale={locale}>
        <RoutingVisual compact />
      </MarketingSection>

      <MarketingSection kicker="Cost" title={fr ? "Le modèle premium n’est pas toujours la bonne valeur par défaut." : "The premium model is not always the right default."} description={<p>{fr ? "TokRouter suit déjà le coût exact remonté par le fournisseur et applique une marge publique. La sélection automatique d’un modèle moins cher reste une fonction à venir." : "TokRouter already tracks the exact cost reported by the provider and applies a public margin. Automatic selection of a less expensive model remains a coming-soon capability."}</p>} status={PRODUCT_STATUS.automaticCostOptimization} locale={locale} reverse>
        <CostVisual locale={locale} />
      </MarketingSection>

      <MarketingSection kicker="Quality Target" title={fr ? "Optimiser sous une contrainte de qualité." : "Optimize under a quality constraint."} description={<p>{fr ? "Le Quality Target prévu recherchera le candidat le moins cher qui atteint un seuil défini, avec une provenance claire des scores." : "The planned Quality Target will look for the least expensive candidate that reaches a defined threshold, with clear score provenance."}</p>} status={PRODUCT_STATUS.qualityTarget} locale={locale}>
        <QualityVisual locale={locale} />
      </MarketingSection>

      <section className="marketing-section architecture-section"><div className="centered-section-copy"><span className="eyebrow">Architecture</span><h2>{fr ? "Indépendant par API. Intégré dans PinLLM." : "Independent by API. Integrated into PinLLM."}</h2><p>{fr ? "La même passerelle sert le chat web, les clients API, le CLI de développement et, à terme, les décisions automatiques de PinLLM." : "The same gateway serves the web chat, API clients, the development CLI, and eventually PinLLM automatic decisions."}</p></div><ArchitectureVisual locale={locale} /></section>
    </main>
  );
}

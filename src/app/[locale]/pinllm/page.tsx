import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { AutoModelDemo } from "@/components/marketing/auto-model-demo";
import { CapabilityGrid, ProductPageHero, StatusLegend, type Capability } from "@/components/marketing/product-page";
import { ContextVisual, CouncilVisual, LocalVisual, PrivacyFlowVisual, TeamVisual, WorkspaceVisual } from "@/components/marketing/product-visuals";
import { MarketingSection, QuoteLine } from "@/components/marketing/section";
import { PRODUCT_STATUS } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const fr = locale === "fr";
  return {
    title: "PinLLM | Universal multi-model AI workspace",
    description: fr ? "Découvrez PinLLM, l’espace de travail multi-modèle alimenté par TokRouter, avec chat, contexte, agents, MCP, Skills et contrôle des coûts." : "Meet PinLLM, the multi-model AI workspace powered by TokRouter, with chat, context, agents, MCP, Skills, and cost controls.",
    alternates: { canonical: locale === "fr" ? "/pinllm" : `/${locale}/pinllm` },
    openGraph: { title: "PinLLM | One AI workspace. Every model.", description: "The universal AI workspace powered by TokRouter.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] },
    twitter: { card: "summary_large_image", title: "PinLLM", description: "One AI workspace. Every model.", images: ["/og.png"] },
  };
}

export default async function PinLLMPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const capabilities: Capability[] = [
    { name: "Universal Chat", status: PRODUCT_STATUS.universalChat, description: fr ? "Chat multi-modèle avec sélection manuelle, streaming, historique serveur et rendu Markdown." : "Multi-model chat with manual model selection, streaming, server-side history, and Markdown rendering." },
    { name: "Files", status: PRODUCT_STATUS.files, description: fr ? "Images, PDF, documents Office, archives et fichiers de code avec extraction de contenu." : "Images, PDFs, Office documents, archives, and code files with content extraction." },
    { name: "Auto Model", status: PRODUCT_STATUS.autoModel, description: fr ? "Sélection automatique selon le but, les capacités, la qualité, le coût et la vitesse." : "Automatic selection based on the goal, capabilities, quality, cost, and speed." },
    { name: "PinCode", status: PRODUCT_STATUS.pinCode, description: fr ? "Agent de développement en aperçu CLI, actuellement nommé TokCode dans le dépôt." : "Development agent in CLI preview, currently named TokCode in the repository." },
    { name: "Council", status: PRODUCT_STATUS.council, description: fr ? "Consultation indépendante de plusieurs modèles et synthèse des désaccords." : "Independent consultation of multiple models and synthesis of disagreements." },
    { name: "Context Vault", status: PRODUCT_STATUS.contextVault, description: fr ? "Contexte persistant indépendant du modèle et organisé par projet." : "Model-independent persistent context organized by project." },
    { name: "Context Debugger", status: PRODUCT_STATUS.contextDebugger, description: fr ? "Inspection de ce que le modèle reçoit, de sa provenance et de son coût contextuel." : "Inspection of what the model receives, where it came from, and its context cost." },
    { name: "Smart Compression", status: PRODUCT_STATUS.smartCompression, description: fr ? "Compression du contexte selon la tâche tout en conservant les informations importantes." : "Task-aware context compression while retaining important information." },
    { name: "Replay", status: PRODUCT_STATUS.replay, description: fr ? "Relancer un prompt avec un autre modèle ou une autre politique de routage." : "Replay a prompt with another model or routing policy." },
    { name: "Compare & Merge", status: PRODUCT_STATUS.compareMerge, description: fr ? "Comparer plusieurs réponses et fusionner les meilleurs éléments." : "Compare multiple responses and merge their strongest elements." },
    { name: "MCP", status: PRODUCT_STATUS.mcp, description: fr ? "Configuration MCP disponible dans le CLI bêta. Galerie et permissions PinLLM à venir." : "MCP configuration is available in the beta CLI. PinLLM gallery and permissions are coming soon." },
    { name: "Skills", status: PRODUCT_STATUS.skills, description: fr ? "Chargeur de Skills disponible dans le CLI bêta. Interface PinLLM à venir." : "Skills loader available in the beta CLI. PinLLM interface is coming soon." },
    { name: "Workspaces", status: PRODUCT_STATUS.workspaces, description: fr ? "Espaces personnels et partagés avec contexte, politiques et accès dédiés." : "Personal and shared spaces with dedicated context, policies, and access." },
    { name: "User BYOK", status: PRODUCT_STATUS.userByok, description: fr ? "Clés fournisseur propres à chaque utilisateur. Non disponible dans l’implémentation actuelle." : "Provider keys owned by each user. Not available in the current implementation." },
    { name: "Local Models", status: PRODUCT_STATUS.localRouting, description: fr ? "Routage Ollama, LM Studio, llama.cpp et vLLM selon la politique choisie." : "Routing to Ollama, LM Studio, llama.cpp, and vLLM based on the selected policy." },
    { name: "Budgets", status: PRODUCT_STATUS.userBudgets, description: fr ? "Plafonds mensuels et prise en compte du budget dans la sélection." : "Monthly limits and budget-aware model selection." },
  ];

  return (
    <main className="marketing-page product-detail-page">
      <ProductPageHero eyebrow="PinLLM" title={fr ? "Un seul espace de travail. Tous les modèles." : "One AI workspace. Every model."} description={fr ? "PinLLM est l’interface universelle alimentée par TokRouter. Le chat multi-modèle actuel constitue la base disponible. L’orchestration automatique, le contexte portable et les outils avancés sont construits au-dessus de cette base." : "PinLLM is the universal interface powered by TokRouter. The current multi-model chat is the available foundation. Automatic orchestration, portable context, and advanced tools are being built on top of it."} status={PRODUCT_STATUS.pinllm} locale={locale} primary={{ href: "/chat", label: fr ? "Essayer le chat actuel" : "Try the current chat", event: "Start Trial" }} secondary={{ href: "/pricing", label: fr ? "Voir les tarifs" : "View pricing" }}>
        <WorkspaceVisual locale={locale} />
      </ProductPageHero>

      <section className="marketing-section status-intro"><div><span className="eyebrow">Product status</span><h2>{fr ? "La vision, sans masquer l’état réel." : "The vision, without hiding the current state."}</h2></div><StatusLegend locale={locale} /></section>

      <CapabilityGrid title={fr ? "Tout ce que PinLLM rassemble." : "Everything PinLLM brings together."} intro={fr ? "Chaque capacité porte un statut fondé sur le code présent dans ce dépôt." : "Every capability has a status grounded in the code currently present in this repository."} capabilities={capabilities} locale={locale} />

      <MarketingSection kicker="Auto Model" title={fr ? "Le but avant le modèle." : "The goal before the model."} description={<><p>{fr ? "L’interface prévue rend le routage compréhensible et contrôlable, avec des profils explicites plutôt qu’une décision opaque." : "The planned interface makes routing understandable and controllable, with explicit profiles instead of an opaque decision."}</p><QuoteLine>{fr ? "Vous choisissez le but. TokRouter choisit le modèle." : "You choose the goal. TokRouter chooses the model."}</QuoteLine></>} status={PRODUCT_STATUS.autoModel} locale={locale}>
        <AutoModelDemo locale={locale} />
      </MarketingSection>

      <MarketingSection kicker="Council" title={fr ? "Plusieurs avis. Une recommandation lisible." : "Multiple opinions. One readable recommendation."} description={<p>{fr ? "Council est prévu pour les décisions où un second avis compte. Il fera ressortir les divergences avant de produire une synthèse." : "Council is designed for decisions where a second opinion matters. It will surface divergence before producing a synthesis."}</p>} status={PRODUCT_STATUS.council} locale={locale} reverse>
        <CouncilVisual locale={locale} />
      </MarketingSection>

      <MarketingSection id="context" kicker="Context" title={fr ? "Votre contexte vous suit." : "Your context follows you."} description={<p>{fr ? "Le Context Vault, le Debugger et Smart Compression formeront une couche de contexte portable entre les modèles. L’historique actuel reste stocké côté serveur par conversation et n’est pas encore un vault transversal." : "Context Vault, Debugger, and Smart Compression will form a portable context layer across models. Current history remains stored server-side per conversation and is not yet a cross-model vault."}</p>} status={PRODUCT_STATUS.contextVault} locale={locale}>
        <ContextVisual locale={locale} />
      </MarketingSection>

      <MarketingSection kicker="Privacy" title={fr ? "Une confidentialité décrite avec précision." : "Privacy described precisely."} description={<p>{fr ? "Les requêtes actuelles passent par l’infrastructure TokRouter et sont transmises au fournisseur sélectionné. Les conversations web et les journaux d’usage sont stockés selon la politique de confidentialité. Le BYOK utilisateur et le mode local ne sont pas encore disponibles." : "Current requests pass through TokRouter infrastructure and are transmitted to the selected provider. Web conversations and usage logs are stored as described in the privacy policy. User BYOK and local mode are not yet available."}</p>} status={PRODUCT_STATUS.userByok} locale={locale} reverse>
        <PrivacyFlowVisual locale={locale} />
      </MarketingSection>

      <MarketingSection kicker="Local + Teams" title={fr ? "Du poste personnel au workspace d’équipe." : "From a personal machine to a team workspace."} description={<p>{fr ? "Les modèles locaux, les budgets et les workspaces partagés sont une même extension logique : contrôler où le travail s’exécute, combien il coûte et qui peut y accéder." : "Local models, budgets, and shared workspaces are one logical extension: control where work runs, what it costs, and who can access it."}</p>} status={PRODUCT_STATUS.teams} locale={locale}>
        <div className="stacked-visuals"><LocalVisual locale={locale} /><TeamVisual locale={locale} /></div>
      </MarketingSection>
    </main>
  );
}

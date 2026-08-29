import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { AutoModelDemo } from "@/components/marketing/auto-model-demo";
import { ComparisonTable } from "@/components/marketing/comparison-table";
import {
  ArchitectureVisual,
  ContextVisual,
  CostVisual,
  CouncilVisual,
  LocalVisual,
  McpVisual,
  PinCodeVisual,
  PrivacyFlowVisual,
  QualityVisual,
  SkillVisual,
  TeamVisual,
  WorkspaceVisual,
} from "@/components/marketing/product-visuals";
import { RoutingVisual } from "@/components/marketing/routing-visual";
import { FeatureList, MarketingSection, QuoteLine } from "@/components/marketing/section";
import { StatusPill } from "@/components/marketing/status-pill";
import { Link } from "@/i18n/navigation";
import { PRODUCT_STATUS } from "@/lib/product-marketing";
import { getActivePlans } from "@/lib/pricing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const french = locale === "fr";
  return {
    title: "TokRouter + PinLLM | Stop choosing AI models",
    description: french
      ? "TokRouter choisit le bon modèle selon la qualité, le coût, la vitesse et les capacités. PinLLM réunit tous vos modèles dans un seul espace de travail."
      : "TokRouter selects the right model based on quality, cost, speed, and capabilities. PinLLM gives you one workspace for every model.",
    alternates: { canonical: locale === "fr" ? "/" : `/${locale}` },
    openGraph: {
      title: "Stop choosing AI models.",
      description: "One AI workspace. Every model. Automatically optimized.",
      type: "website",
      images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Stop choosing AI models.",
      description: "One AI workspace. Every model. Automatically optimized.",
      images: ["/og.png"],
    },
  };
}

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const activePlans = await getActivePlans().catch(() => []);

  return (
    <main className="marketing-page">
      <section className="marketing-hero">
        <div className="hero-copy">
          <div className="hero-kicker-row">
            <span className="eyebrow">TokRouter + PinLLM</span>
            <StatusPill status={PRODUCT_STATUS.pinllm} locale={locale} />
          </div>
          <h1>Stop choosing AI models.</h1>
          <p className="hero-lead">
            {fr
              ? "TokRouter route chaque requête vers le bon modèle selon la qualité, le coût, la vitesse et les capacités. Le routage automatique est la prochaine étape de cette couche d’intelligence."
              : "TokRouter routes every request to the right model based on quality, cost, speed and capabilities. Automatic routing is the next step for this intelligence layer."}
          </p>
          <p className="hero-support">
            {fr ? "PinLLM réunit tous vos modèles dans un seul espace de travail." : "PinLLM gives you one workspace to use them all."}
          </p>
          <div className="hero-actions">
            <Link href="/pinllm" className="nb-btn nb-btn-lg bg-yellow" data-event="View PinLLM">
              {fr ? "Découvrir PinLLM" : "Discover PinLLM"}<span aria-hidden="true">↗</span>
            </Link>
            <Link href="/tokrouter" className="nb-btn nb-btn-lg bg-card" data-event="View TokRouter">
              {fr ? "Explorer TokRouter" : "Explore TokRouter"}<span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="hero-metrics" aria-label={fr ? "Capacités clés" : "Core capabilities"}>
            {["Transparent API costs", "Multi-provider", "API keys", "OpenAI + Anthropic compatible", "Manual model control"].map((item) => (
              <span key={item}><i aria-hidden="true" />{item}</span>
            ))}
          </div>
        </div>
        <div className="hero-product-visual">
          <RoutingVisual />
          <p className="visual-disclaimer">
            {fr ? "Interface conceptuelle. Le routage automatique est en développement." : "Concept interface. Automatic routing is in development."}
          </p>
        </div>
      </section>

      <section className="marketing-section intro-strip" aria-label="Product positioning">
        <p>One AI workspace. Every model. Automatically optimized.</p>
      </section>

      <MarketingSection
        id="pinllm"
        kicker="Meet PinLLM"
        title={fr ? "Un espace universel pour travailler avec l’IA." : "The universal AI workspace powered by TokRouter."}
        description={<><p>{fr ? "Utilisez OpenAI, Anthropic, Google et d’autres modèles depuis la même interface. Aujourd’hui, vous choisissez le modèle. Demain, TokRouter choisira automatiquement le meilleur pour chaque tâche." : "Use OpenAI, Anthropic, Google and more from the same interface. Today, you choose the model. Next, TokRouter will automatically decide which model is best for each task."}</p><FeatureList items={["Universal Chat", "Auto Model", "PinCode", "Council", "Context Vault", "MCP", "Skills", "Usage & Budgets"]} /><Link href="/pinllm" className="text-link" data-event="View PinLLM">{fr ? "Découvrir PinLLM" : "Discover PinLLM"} →</Link></>}
        status={PRODUCT_STATUS.pinllm}
        locale={locale}
      >
        <WorkspaceVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="auto-model"
        kicker="Auto Model"
        title={fr ? "Un prompt. Le bon modèle." : "One prompt. The right model."}
        description={<><p>{fr ? "Définissez votre objectif et un profil. TokRouter évaluera les capacités, le coût et la latence pour sélectionner un candidat approprié." : "Set the goal and a profile. TokRouter will evaluate capabilities, cost, and latency to select an appropriate candidate."}</p><QuoteLine>{fr ? "Vous choisissez l’objectif. TokRouter choisit le modèle." : "You choose the goal. TokRouter chooses the model."}</QuoteLine></>}
        status={PRODUCT_STATUS.autoModel}
        locale={locale}
        reverse
      >
        <AutoModelDemo locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="costs"
        kicker={fr ? "Optimisation des coûts" : "Cost optimization"}
        title={fr ? "Dépensez pour l’intelligence, pas pour des choix premium par défaut." : "Spend on intelligence, not expensive defaults."}
        description={<><p>{fr ? "Beaucoup d’applications envoient chaque requête au même modèle premium. Le routage intelligent pourra utiliser un modèle moins cher lorsqu’il est suffisant et réserver les modèles premium aux tâches difficiles." : "Many applications send every request to the same premium model. Intelligent routing can use a less expensive model when it is sufficient and reserve premium models for difficult tasks."}</p><h3>{fr ? "Définissez votre budget mensuel." : "Set your monthly budget."}</h3><p>{fr ? "Les budgets utilisateur et leur prise en compte dans le routage sont à venir." : "User budgets and budget-aware routing are coming soon."}</p></>}
        status={PRODUCT_STATUS.automaticCostOptimization}
        locale={locale}
      >
        <CostVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="quality-target"
        kicker="Quality Target"
        title={fr ? "Définissez la qualité. Laissez TokRouter optimiser le reste." : "Define quality. Let TokRouter optimize the rest."}
        description={<p>{fr ? "Le Quality Target pourra sélectionner le modèle le moins cher qui satisfait le niveau demandé. Les scores dépendront toujours des benchmarks et évaluations configurés." : "Quality Target can select the least expensive model that meets the requested level. Scores will always depend on configured benchmarks and evaluations."}</p>}
        status={PRODUCT_STATUS.qualityTarget}
        locale={locale}
        reverse
      >
        <QualityVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="pincode"
        kicker="Meet PinCode"
        title="Codex-style development. Any model."
        description={<><p>{fr ? "Un agent de développement indépendant des fournisseurs, conçu pour comprendre le dépôt, modifier les fichiers, exécuter des commandes et tests, corriger les échecs et revoir les diffs." : "A provider-agnostic development agent designed to understand your repository, edit files, run commands and tests, fix failures, and review diffs."}</p><FeatureList items={["Understands your repository", "Edits files", "Runs commands and tests", "Fixes failures", "Reviews diffs", "Multiple AI providers"]} /><QuoteLine>{fr ? "Une tâche. Plusieurs modèles. Orchestrés automatiquement." : "One task. Multiple models. Automatically orchestrated."}</QuoteLine><Link href="/pincode" className="text-link" data-event="View PinCode">{fr ? "Explorer PinCode" : "Explore PinCode"} →</Link></>}
        status={PRODUCT_STATUS.pinCode}
        locale={locale}
      >
        <PinCodeVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="council"
        kicker="Council Mode"
        title={fr ? "Ne faites pas confiance à un seul modèle. Demandez au conseil." : "Don't trust one model. Ask the council."}
        description={<p>{fr ? "Council interrogera plusieurs modèles indépendants, fera ressortir les accords, désaccords et risques, puis synthétisera une recommandation finale." : "Council will ask several independent models, surface agreement, disagreements, and risks, then synthesize a final recommendation."}</p>}
        status={PRODUCT_STATUS.council}
        locale={locale}
        reverse
      >
        <CouncilVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="context-vault"
        kicker="Context Vault"
        title={fr ? "Votre contexte ne devrait pas appartenir à un seul fournisseur." : "Your context should not belong to one AI provider."}
        description={<><p>{fr ? "Vos projets, instructions, documents et mémoires pourront rester dans PinLLM et vous suivre d’un modèle à l’autre." : "Your projects, instructions, documents, and memories can stay inside PinLLM and follow you across models."}</p><QuoteLine>{fr ? "Changez de modèle. Gardez votre contexte." : "Change model. Keep your context."}</QuoteLine></>}
        status={PRODUCT_STATUS.contextVault}
        locale={locale}
      >
        <ContextVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="privacy"
        kicker={fr ? "Confidentialité" : "Privacy"}
        title={fr ? "Vos fournisseurs. Votre choix. Une circulation des données expliquée." : "Your providers. Your choice. A data flow you can understand."}
        description={<><p>{fr ? "L’implémentation actuelle relaie les requêtes via l’infrastructure TokRouter vers OpenRouter ou un fournisseur compatible OpenAI configuré par l’administrateur. Le contenu envoyé au modèle transite donc par TokRouter et le fournisseur choisi." : "The current implementation relays requests through TokRouter infrastructure to OpenRouter or an administrator-configured OpenAI-compatible provider. Content sent to the model therefore passes through TokRouter and the selected provider."}</p><p>{fr ? "Le BYOK utilisateur, ainsi que des modes Cloud, Private et Local distincts, sont à venir. Nous ne prétendons pas que PinStudio ne voit aucune donnée." : "User BYOK and distinct Cloud, Private, and Local modes are coming soon. We do not claim that PinStudio cannot see any data."}</p><Link href="/legal/privacy" className="text-link">{fr ? "Lire la politique de confidentialité" : "Read the privacy policy"} →</Link></>}
        status={PRODUCT_STATUS.userByok}
        locale={locale}
        reverse
      >
        <PrivacyFlowVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="local-models"
        kicker="Local AI"
        title={fr ? "Le cloud quand nécessaire. Le local quand possible." : "Cloud when needed. Local when possible."}
        description={<p>{fr ? "TokRouter pourra router des tâches simples vers Ollama, LM Studio, llama.cpp ou vLLM, et réserver les API premium aux tâches complexes. Cette fonction n’est pas encore implémentée." : "TokRouter will be able to route simple tasks to Ollama, LM Studio, llama.cpp, or vLLM and reserve premium APIs for complex tasks. This capability is not implemented yet."}</p>}
        status={PRODUCT_STATUS.localRouting}
        locale={locale}
      >
        <LocalVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="mcp"
        kicker="MCP"
        title={fr ? "Connectez votre IA à vos outils." : "Connect your AI to your tools."}
        description={<><p>{fr ? "Le CLI PinCode bêta peut déjà charger des serveurs MCP définis par configuration. Les intégrations en un clic, les contrôles de permission dans PinLLM et l’accès limité au workspace sont à venir." : "The beta PinCode CLI can already load MCP servers defined by configuration. One-click integrations, PinLLM permission controls, and workspace-scoped access are coming soon."}</p></>}
        status={PRODUCT_STATUS.mcp}
        locale={locale}
        reverse
      >
        <McpVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="skills"
        kicker="Skills"
        title={fr ? "Construisez une fois. Utilisez avec chaque modèle." : "Build once. Use with every model."}
        description={<p>{fr ? "Les Skills regroupent instructions, outils, MCP, contexte et préférences de modèle. Leur chargeur existe dans le CLI bêta. Le PinStore viendra plus tard et n’est pas annoncé comme disponible." : "Skills bundle instructions, tools, MCP, context, and model preferences. A Skills loader exists in the beta CLI. PinStore is coming later and is not presented as available."}</p>}
        status={PRODUCT_STATUS.skills}
        locale={locale}
      >
        <SkillVisual locale={locale} />
      </MarketingSection>

      <MarketingSection
        id="teams"
        kicker="Teams"
        title={fr ? "Pensé aussi pour les équipes." : "Built for teams too."}
        description={<><p>{fr ? "Workspaces partagés, rôles, budgets centralisés, permissions de modèles, MCP et Skills partagés, analytics et journaux d’audit font partie de la vision équipe." : "Shared workspaces, roles, centralized budgets, model permissions, shared MCP and Skills, analytics, and audit logs are part of the team vision."}</p><FeatureList items={["Shared workspaces", "Centralized API budgets", "Model permissions", "Shared Skills & MCP", "Team analytics", "Audit logs", "Roles"]} /><Link href="/teams" className="text-link">{fr ? "Voir la vision équipe" : "Explore the team vision"} →</Link></>}
        status={PRODUCT_STATUS.teams}
        locale={locale}
        reverse
      >
        <TeamVisual locale={locale} />
      </MarketingSection>

      <section id="architecture" className="marketing-section architecture-section">
        <div className="centered-section-copy"><span className="eyebrow">How it works</span><h2>{fr ? "Un écosystème, des responsabilités claires." : "One ecosystem. Clear responsibilities."}</h2><p>{fr ? "PinLLM est l’interface. TokRouter est la couche d’intelligence. Les fournisseurs apportent les modèles. MCP apporte les outils." : "PinLLM is the workspace. TokRouter is the intelligence layer. Providers bring the models. MCP brings the tools."}</p></div>
        <ArchitectureVisual locale={locale} />
      </section>

      <section className="marketing-section comparison-section">
        <div className="centered-section-copy"><span className="eyebrow">Comparison</span><h2>{fr ? "La différence, en un coup d’œil." : "The difference, at a glance."}</h2><p>{fr ? "Une lecture par catégorie, sans comparaison agressive avec des concurrents spécifiques." : "A category-level view without aggressive claims about specific competitors."}</p></div>
        <ComparisonTable locale={locale} />
      </section>

      <section className="marketing-section pricing-teaser">
        <div><span className="eyebrow">Pricing</span><h2>{fr ? "Commencez par le chat actuel. Passez à PinLLM quand il sera prêt." : "Start with today's chat. Move to PinLLM when it is ready."}</h2><p>{fr ? "PinLLM Free est en bêta sous la forme du chat TokRouter actuel. Pro et Team restent à venir. Aucun faux checkout n’a été ajouté." : "PinLLM Free is represented by the current TokRouter chat beta. Pro and Team remain coming soon. No fake checkout has been added."}</p></div>
        <div className="pricing-teaser-actions"><Link href="/pricing" className="nb-btn nb-btn-lg bg-yellow" data-event="View Pricing">{fr ? "Voir les tarifs et statuts" : "View pricing & status"} →</Link>{activePlans.length > 0 && <span className="status-pill status-available"><span className="status-dot" />{activePlans.length} {fr ? "offre TokRouter active" : "active TokRouter plan"}{activePlans.length > 1 ? "s" : ""}</span>}</div>
      </section>

      <section className="marketing-section final-ecosystem-cta">
        <span className="eyebrow">TokRouter + PinLLM</span>
        <h2>Stop choosing AI models.</h2>
        <p>{fr ? "Essayez le chat multi-modèle déjà disponible ou explorez la vision complète de PinLLM." : "Try the multi-model chat available today or explore the complete PinLLM vision."}</p>
        <div><Link href="/chat" className="nb-btn nb-btn-lg bg-blue">{fr ? "Ouvrir le chat" : "Open the chat"} →</Link><Link href="/pinllm" className="nb-btn nb-btn-lg bg-card">{fr ? "Découvrir PinLLM" : "Discover PinLLM"} ↗</Link></div>
      </section>
    </main>
  );
}

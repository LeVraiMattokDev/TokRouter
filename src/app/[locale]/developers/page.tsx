import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { CodeSnippet } from "@/components/code-snippet";
import { ProductPageHero } from "@/components/marketing/product-page";
import { McpVisual } from "@/components/marketing/product-visuals";
import { MarketingSection } from "@/components/marketing/section";
import { StatusPill } from "@/components/marketing/status-pill";
import { API_BASE_URL } from "@/lib/site";
import { PRODUCT_STATUS } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const fr = locale === "fr";
  return {
    title: "Developers | TokRouter API and PinCode",
    description: fr ? "Intégrez plusieurs modèles avec les API TokRouter compatibles OpenAI et Anthropic, consultez le catalogue et utilisez PinCode." : "Integrate multiple models through TokRouter's OpenAI and Anthropic-compatible APIs, browse the catalog, and use PinCode.",
    alternates: { canonical: locale === "fr" ? "/developers" : `/${locale}/developers` },
    openGraph: { title: "Developers | TokRouter API and PinCode", description: "One API for multiple AI models, with OpenAI and Anthropic compatibility.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] },
    twitter: { card: "summary_large_image", title: "Developers | TokRouter", description: "One API for multiple AI models.", images: ["/og.png"] },
  };
}

export default async function DevelopersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const openAiExample = `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.TOKROUTER_API_KEY,
  baseURL: "${API_BASE_URL}",
});

const response = await client.chat.completions.create({
  model: "openai/gpt-4o-mini",
  messages: [{ role: "user", content: "Explain this diff" }],
  stream: false,
});

console.log(response.choices[0].message.content);`;
  const routingConcept = `POST /v1/chat  # planned API, not available yet

routing:
  mode: balanced
  max_cost: 0.05
  min_quality: 85
messages:
  - role: user
    content: "Review this architecture"`;

  return (
    <main className="marketing-page product-detail-page developer-page">
      <ProductPageHero eyebrow="Developers" title={fr ? "Une API. Plusieurs modèles." : "One API. Multiple models."} description={fr ? "TokRouter expose aujourd’hui des API compatibles OpenAI et Anthropic. Utilisez les SDK officiels que vous connaissez déjà, avec une base URL et une clé TokRouter." : "TokRouter exposes OpenAI and Anthropic-compatible APIs today. Use the official SDKs you already know with a TokRouter base URL and key."} status="available" locale={locale} primary={{ href: fr ? "/docs/connecter-api" : "/docs/connect-the-api", label: fr ? "Lire le guide API" : "Read the API guide" }} secondary={{ href: "/settings", label: fr ? "Gérer les clés" : "Manage keys" }}>
        <div className="api-hero-console product-mockup"><span className="routing-label">Base URL</span><code>{API_BASE_URL}</code><div><StatusPill status="available" locale={locale} /><span>OpenAI SDK</span><span>Anthropic SDK</span><span>Streaming</span></div></div>
      </ProductPageHero>

      <section id="api" className="marketing-section developer-section">
        <div className="developer-section-copy"><span className="eyebrow">TokRouter API</span><h2>{fr ? "Compatible avec votre code existant." : "Compatible with your existing code."}</h2><p>{fr ? "Créez une clé dans les paramètres, remplacez la base URL, puis appelez un modèle activé dans le catalogue." : "Create a key in Settings, replace the base URL, then call an enabled model from the catalog."}</p></div>
        <div className="api-example" data-event="Copy API Example"><CodeSnippet code={openAiExample} copyLabel={fr ? "Copier" : "Copy"} copiedLabel={fr ? "Copié" : "Copied"} failedLabel={fr ? "Copie impossible" : "Copy unavailable"} /></div>
      </section>

      <section className="marketing-section endpoint-section">
        <div className="centered-section-copy"><span className="eyebrow">Available endpoints</span><h2>{fr ? "Uniquement ce qui existe réellement." : "Only what actually exists."}</h2><p>{fr ? "Les chemins incluent le préfixe /api de l’application déployée." : "Paths include the deployed application's /api prefix."}</p></div>
        <div className="endpoint-table-wrap"><table className="endpoint-table"><thead><tr><th>Method</th><th>Path</th><th>{fr ? "Rôle" : "Purpose"}</th><th>Status</th></tr></thead><tbody>
          <tr><td>POST</td><td><code>/api/v1/chat/completions</code></td><td>{fr ? "Chat OpenAI, streaming inclus" : "OpenAI chat, including streaming"}</td><td><StatusPill status="available" locale={locale} /></td></tr>
          <tr><td>POST</td><td><code>/api/v1/messages</code></td><td>{fr ? "Messages Anthropic, outils et streaming" : "Anthropic Messages, tools, and streaming"}</td><td><StatusPill status="available" locale={locale} /></td></tr>
          <tr><td>POST</td><td><code>/api/v1/messages/count_tokens</code></td><td>{fr ? "Comptage local des tokens" : "Local token counting"}</td><td><StatusPill status="available" locale={locale} /></td></tr>
          <tr><td>GET</td><td><code>/api/v1/models</code></td><td>{fr ? "Catalogue compatible OpenAI" : "OpenAI-compatible catalog"}</td><td><StatusPill status="available" locale={locale} /></td></tr>
          <tr><td>GET</td><td><code>/api/v1/models/catalog</code></td><td>{fr ? "Catalogue enrichi TokRouter" : "Enriched TokRouter catalog"}</td><td><StatusPill status="available" locale={locale} /></td></tr>
        </tbody></table></div>
      </section>

      <MarketingSection kicker="Routing API" title={fr ? "Une politique conceptuelle, pas encore un contrat API." : "A conceptual policy, not an API contract yet."} description={<><p>{fr ? "Le format ci-contre illustre la direction d’une future API de routage. L’endpoint POST /v1/chat, les champs mode, max_cost et min_quality ne sont pas implémentés et ne doivent pas être utilisés en production." : "The format shown illustrates the direction of a future routing API. The POST /v1/chat endpoint and the mode, max_cost, and min_quality fields are not implemented and must not be used in production."}</p><StatusPill status={PRODUCT_STATUS.autoModel} locale={locale} /></>} status={PRODUCT_STATUS.autoModel} locale={locale} reverse>
        <CodeSnippet code={routingConcept} copyLabel={fr ? "Copier le concept" : "Copy concept"} copiedLabel={fr ? "Copié" : "Copied"} failedLabel={fr ? "Copie impossible" : "Copy unavailable"} />
      </MarketingSection>

      <section className="marketing-section developer-grid-section">
        <article><span className="eyebrow">API keys</span><h2>{fr ? "Clés personnelles TokRouter." : "Personal TokRouter keys."}</h2><p>{fr ? "Les clés sk-tok et sk-ant-tok sont hachées en base et ne sont affichées en clair qu’une fois à la création. Elles donnent accès au solde TokRouter, pas directement à une clé fournisseur BYOK." : "sk-tok and sk-ant-tok keys are hashed in the database and shown in plaintext only once when created. They access the TokRouter balance, not a direct provider BYOK key."}</p><StatusPill status="available" locale={locale} /></article>
        <article><span className="eyebrow">SDK</span><h2>{fr ? "Pas de SDK propriétaire requis." : "No proprietary SDK required."}</h2><p>{fr ? "Utilisez aujourd’hui les SDK OpenAI ou Anthropic. Un SDK TokRouter dédié n’existe pas dans ce dépôt." : "Use the OpenAI or Anthropic SDKs today. A dedicated TokRouter SDK does not exist in this repository."}</p><StatusPill status="available" locale={locale} /></article>
        <article><span className="eyebrow">Events</span><h2>{fr ? "Webhooks développeur à venir." : "Developer webhooks are coming later."}</h2><p>{fr ? "Les webhooks présents sont internes à la facturation Stripe. Aucun système public d’événements ou de webhooks produit n’est documenté comme disponible." : "Existing webhooks are internal to Stripe billing. No public product event or webhook system is documented as available."}</p><StatusPill status="coming-soon" locale={locale} /></article>
      </section>

      <MarketingSection id="mcp" kicker="MCP" title={fr ? "Des outils contrôlés dans le CLI bêta." : "Controlled tools in the beta CLI."} description={<p>{fr ? "PinCode peut charger des serveurs MCP stdio ou SSE depuis .mcp.json. Une intégration graphique PinLLM et une galerie en un clic ne sont pas encore disponibles." : "PinCode can load stdio or SSE MCP servers from .mcp.json. A PinLLM graphical integration and one-click gallery are not yet available."}</p>} status={PRODUCT_STATUS.mcp} locale={locale}>
        <McpVisual locale={locale} />
      </MarketingSection>
    </main>
  );
}

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSession } from "@/lib/session";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const french = locale === "fr";
  return {
    title: french ? "TokRouter et PinLLM" : "TokRouter and PinLLM",
    description: french
      ? "TokRouter connecte PinLLM à un catalogue multi-modèle et à une API compatible OpenAI."
      : "TokRouter connects PinLLM to a multi-model catalog and an OpenAI-compatible API.",
    alternates: { canonical: locale === "fr" ? "/" : `/${locale}` },
  };
}

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const session = await getSession().catch(() => null);

  return (
    <main className="marketing-page">
      <section className="marketing-hero">
        <div className="hero-copy">
          <div className="hero-kicker-row"><span className="eyebrow">TokRouter + PinLLM</span></div>
          <h1>{fr ? "L’application de bureau et l’API, enfin reliées." : "The desktop application and the API, connected."}</h1>
          <p className="hero-lead">
            {fr
              ? "PinLLM est l’espace de travail local. TokRouter fournit un catalogue de modèles, une clé API unique et des endpoints compatibles OpenAI."
              : "PinLLM is the local workspace. TokRouter provides a model catalog, one API key, and OpenAI-compatible endpoints."}
          </p>
          <div className="hero-actions">
            <Link href={session ? "/settings" : "/register"} className="nb-btn nb-btn-lg bg-yellow">{session ? (fr ? "Créer ou gérer une clé" : "Create or manage a key") : (fr ? "Créer un compte pour gérer une clé" : "Create an account to manage a key")}</Link>
            <Link href="/pinllm" className="nb-btn nb-btn-lg bg-card">{fr ? "Voir PinLLM" : "View PinLLM"}</Link>
            {/* L'accueil ne menait nulle part vers l'abonnement : un visiteur
                décidé à payer devait deviner l'entrée « Tarifs » du menu. */}
            <Link href="/pricing" className="text-link">{fr ? "Voir les tarifs" : "View pricing"}</Link>
          </div>
          <div className="hero-metrics" aria-label={fr ? "Éléments disponibles" : "Available parts"}>
            {[
              fr ? "Catalogue de modèles" : "Model catalog",
              fr ? "API compatible OpenAI" : "OpenAI-compatible API",
              fr ? "Clés API révocables" : "Revocable API keys",
              fr ? "Droits PinLLM signés" : "Signed PinLLM access",
            ].map((item) => <span key={item}><i aria-hidden="true" />{item}</span>)}
          </div>
        </div>

        <div className="api-hero-console product-mockup" aria-label={fr ? "Configuration PinLLM" : "PinLLM setup"}>
          <span className="eyebrow">PinLLM / Settings / Providers</span>
          <code>{`Desktop license  Required for private beta\nProvider         TokRouter\nEndpoint         https://tokrouter.mattok.ch/api/v1\nAuthentication   Bearer sk-tok-…\nModels           Loaded from /models\nAccess           Verified with signed entitlements`}</code>
          <div><span>GET /models</span><span>POST /chat/completions</span><span>GET /pinllm/entitlements</span></div>
        </div>
      </section>

      <section className="marketing-section capability-section" aria-labelledby="connection-title">
        <div className="centered-section-copy">
          <span className="eyebrow">{fr ? "Connexion" : "Connection"}</span>
          <h2 id="connection-title">{fr ? "Une activation claire, puis une clé API." : "Clear activation, then one API key."}</h2>
          <p>{fr ? "La bêta actuelle demande d’abord une licence PinLLM valide. La clé TokRouter est ensuite conservée par PinLLM dans le trousseau du système pour charger le catalogue, envoyer les requêtes et synchroniser les droits. Elle n’est copiée ni dans le navigateur ni dans le workspace." : "The current beta first requires a valid PinLLM license. PinLLM then keeps the TokRouter key in the operating system credential store to load the catalog, make requests, and synchronize access. It is copied neither to the browser nor to the workspace."}</p>
        </div>
        <div className="capability-grid">
          <article><header><h3>1. {fr ? "Activer PinLLM" : "Activate PinLLM"}</h3></header><p>{fr ? "Au premier lancement de la bêta desktop, activez la licence PinLLM fournie séparément." : "On first launch of the desktop beta, activate the separately supplied PinLLM license."}</p></article>
          <article><header><h3>2. {fr ? "Créer une clé TokRouter" : "Create a TokRouter key"}</h3></header><p>{fr ? "Depuis les réglages TokRouter, créez une clé API dédiée à PinLLM. Elle peut être révoquée sans modifier votre licence desktop." : "Create a PinLLM-specific API key in TokRouter settings. It can be revoked without changing the desktop license."}</p></article>
          <article><header><h3>3. {fr ? "Connecter l’application" : "Connect the application"}</h3></header><p>{fr ? "Dans PinLLM, ouvrez Paramètres, puis Fournisseurs, sélectionnez TokRouter et enregistrez la clé." : "In PinLLM, open Settings, then Providers, select TokRouter, and save the key."}</p></article>
          <article><header><h3>4. {fr ? "Utiliser les modèles" : "Use the models"}</h3></header><p>{fr ? "PinLLM vérifie les droits signés, lit le catalogue actuel et refuse les actions locales sensibles sans permission." : "PinLLM verifies signed access, reads the current catalog, and denies sensitive local actions without permission."}</p></article>
        </div>
      </section>

      <section className="marketing-section developer-section" aria-labelledby="api-title">
        <div className="developer-section-copy">
          <span className="eyebrow">API</span>
          <h2 id="api-title">{fr ? "Un contrat explicite, sans couche magique." : "An explicit contract, without a magic layer."}</h2>
          <p>{fr ? "TokRouter reste compatible avec les outils qui parlent déjà OpenAI. PinLLM utilise cette compatibilité, tout en recevant les métadonnées de catalogue et les droits dont il a besoin." : "TokRouter stays compatible with tools that already speak OpenAI. PinLLM uses that compatibility while receiving the catalog metadata and access it needs."}</p>
          <Link href={fr ? "/docs/connecter-api" : "/docs/connect-the-api"} className="text-link">{fr ? "Lire la documentation API" : "Read the API documentation"}</Link>
        </div>
        <div className="api-example product-mockup">
          <pre><code>{`curl https://tokrouter.mattok.ch/api/v1/models \\
  -H "Authorization: Bearer $TOKROUTER_API_KEY"

curl https://tokrouter.mattok.ch/api/v1/pinllm/entitlements \\
  -H "Authorization: Bearer $TOKROUTER_API_KEY"`}</code></pre>
          <p className="demo-note">{fr ? "Les droits retournés ne contiennent ni adresse e-mail, ni solde, ni contenu de conversation." : "Returned access documents contain no email address, balance, or conversation content."}</p>
        </div>
      </section>
    </main>
  );
}

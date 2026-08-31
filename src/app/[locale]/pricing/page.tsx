import { numberLocale as sharedNumberLocale } from "@/lib/numbers";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getPublicPricingData } from "@/lib/pricing";
import { getSession, getUserSubscription } from "@/lib/session";
import { PINLLM_PRICING } from "@/lib/product-marketing";
import { StatusPill } from "@/components/marketing/status-pill";
import { SubscribeButton } from "@/components/subscribe-button";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const fr = locale === "fr";
  return {
    title: "Pricing | PinLLM and TokRouter",
    description: fr ? "Tarifs et disponibilité de PinLLM Free, Pro, Team et des offres TokRouter API actuellement configurées." : "Pricing and availability for PinLLM Free, Pro, Team, and currently configured TokRouter API plans.",
    alternates: { canonical: locale === "fr" ? "/pricing" : `/${locale}/pricing` },
    openGraph: { title: "PinLLM pricing", description: "Clear pricing, clear product status, no fake checkout.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] },
    twitter: { card: "summary_large_image", title: "PinLLM pricing", description: "Clear pricing, clear product status, no fake checkout.", images: ["/og.png"] },
  };
}

type Feature = { label: string; status?: "available" | "beta" | "coming-soon" };

const FALLBACK_PRICING_DATA: Awaited<ReturnType<typeof getPublicPricingData>> = {
  plans: [],
  teamPlans: [],
  config: {
    marginPercent: 30,
    topupCentsPerCredit: 100,
    topupMinEuros: 10,
    topupMaxEuros: 500,
    chatBaseCredits: 0,
    freeTierCharLimit: 100,
    freeTierMsgLimit: 5,
    apiRateLimitPerMinute: 60,
  },
};

function PlanFeatures({ features, locale }: { features: Feature[]; locale: string }) {
  return <ul className="plan-features">{features.map((feature) => <li key={feature.label}><span className={feature.status === "available" ? "feature-check" : "feature-neutral"} aria-hidden="true">{feature.status === "available" ? "✓" : "•"}</span><span>{feature.label}</span>{feature.status && <StatusPill status={feature.status} locale={locale} />}</li>)}</ul>;
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  // Convention partagée avec le reste du site (voir src/lib/numbers.ts) :
  // cette page la définissait pour elle seule, d'où le « 1.99 € » ici et le
  // « 0,18 » sur /models.
  const numberLocale = sharedNumberLocale(locale);
  // Une panne de base rendait exactement le même écran qu'un catalogue vide :
  // le visiteur lisait « aucune offre n'est configurée », ce qui est faux et
  // le décourage définitivement. On distingue les deux cas.
  const [session, pricingResult] = await Promise.all([
    getSession().catch(() => null),
    getPublicPricingData().then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const, data: FALLBACK_PRICING_DATA }),
    ),
  ]);
  const pricingUnavailable = !pricingResult.ok;
  const subscription = session ? await getUserSubscription(session.user.id).catch(() => null) : null;
  const { plans: activePlans, teamPlans, config } = pricingResult.data;

  // Les libellés descriptifs se traduisent ; les noms de produit et les
  // acronymes (TokRouter Auto, PinCode, MCP, BYOK) restent tels quels. Le
  // vocabulaire français suit celui de l'application PinLLM — « Compétences »,
  // « Espaces de travail », « Conseil » — pour qu'un même terme ne change pas
  // de nom entre le site et le produit.
  //
  // Le statut ne se déduit plus du libellé : `label === "Skills"` cassait dès
  // qu'on traduisait, en repassant silencieusement la ligne en « à venir ».
  const freeFeatures: Feature[] = [
    { label: fr ? "Chat multi-fournisseur" : "Multi-provider chat", status: "available" },
    { label: fr ? "Sélection manuelle du modèle" : "Manual model selection", status: "available" },
    { label: fr ? "Fichiers" : "Files", status: "available" },
    { label: fr ? "Historique synchronisé côté serveur" : "Server-synced history", status: "available" },
    { label: fr ? "Analytics d’usage de base" : "Basic usage analytics", status: "available" },
    { label: "BYOK", status: "coming-soon" },
  ];
  const proFeatures: Feature[] = [
    { label: "TokRouter Auto", status: "coming-soon" },
    { label: "PinCode", status: "beta" },
    { label: fr ? "Mode Conseil" : "Council Mode", status: "coming-soon" },
    { label: fr ? "Contexte avancé" : "Advanced Context Vault", status: "coming-soon" },
    { label: fr ? "Compression intelligente du contexte" : "Smart Context Compression", status: "coming-soon" },
    { label: fr ? "Inspecteur de contexte" : "Context Debugger", status: "coming-soon" },
    { label: fr ? "Comparer et fusionner" : "Compare & Merge", status: "coming-soon" },
    { label: "MCP", status: "beta" },
    { label: fr ? "Compétences" : "Skills", status: "beta" },
    { label: fr ? "Analytics avancés" : "Advanced analytics", status: "coming-soon" },
    { label: fr ? "Routage de modèles locaux" : "Local model routing", status: "coming-soon" },
  ];
  const teamFeatures: Feature[] = [
    { label: fr ? "Espaces de travail partagés" : "Shared workspaces", status: "coming-soon" },
    { label: fr ? "Rôles" : "Roles", status: "coming-soon" },
    { label: fr ? "Budgets centralisés" : "Centralized budgets", status: "coming-soon" },
    { label: fr ? "Permissions par modèle" : "Model permissions", status: "coming-soon" },
    { label: fr ? "MCP partagé" : "Shared MCP", status: "coming-soon" },
    { label: fr ? "Compétences partagées" : "Shared Skills", status: "coming-soon" },
    { label: fr ? "Analytics d’équipe" : "Team analytics", status: "coming-soon" },
    { label: fr ? "Journaux d’audit" : "Audit logs", status: "coming-soon" },
  ];

  return (
    <main className="marketing-page pricing-page-new">
      <section className="pricing-hero marketing-section">
        <span className="eyebrow">Pricing + availability</span>
        <h1>{fr ? "Payez quand le produit est prêt." : "Pay when the product is ready."}</h1>
        <p>{fr ? "Le chat multi-modèle actuel est disponible. PinLLM Pro et Team restent des offres prévues, sans faux checkout ni promesse de disponibilité immédiate." : "The current multi-model chat is available. PinLLM Pro and Team remain planned offers with no fake checkout or implied immediate availability."}</p>
      </section>

      {/* Les intertitres pleine largeur étaient des enfants directs de la
          grille à trois colonnes : la carte Free se retrouvait seule dans la
          première colonne, Pro et Team sur une autre rangée, et la troisième
          colonne restait vide. Chaque groupe a désormais sa propre grille. */}
      <section className="marketing-section pinllm-plans" aria-label="PinLLM plans">
        <div className="planned-plans-heading"><span className="eyebrow">PinLLM</span><h2>{fr ? "Base actuelle et offres prévues." : "Current foundation and planned plans."}</h2></div>
        <div className="plan-grid plan-grid-current">
        <article className="pricing-card">
          <header><div><span className="eyebrow">PINLLM FREE</span><h2>0 CHF</h2></div><StatusPill status={PINLLM_PRICING.free.status} locale={locale} /></header>
          <p>{fr ? "La base disponible aujourd’hui, sous la forme du chat TokRouter actuel." : "The foundation available today through the current TokRouter chat."}</p>
          <PlanFeatures features={freeFeatures} locale={locale} />
          <Link href="/chat" className="nb-btn bg-blue">{fr ? "Ouvrir le chat" : "Open the chat"} →</Link>
        </article>
        </div>

        <div className="planned-only-label"><span className="eyebrow">{fr ? "Prévu" : "Planned"}</span><p>{fr ? "PinLLM Pro et Team ne sont pas disponibles à l’achat. Les montants en CHF sont des prix cibles pour un produit suisse, distincts des offres TokRouter configurées dans Stripe." : "PinLLM Pro and Team are not available for purchase. CHF amounts are target prices for a Swiss product and are separate from the TokRouter plans configured in Stripe."}</p></div>

        <div className="plan-grid plan-grid-planned">
        <article className="pricing-card pricing-card-featured">
          <header><div><span className="eyebrow">PINLLM PRO</span><h2>{PINLLM_PRICING.pro.monthlyPriceChf.toLocaleString(numberLocale, { minimumFractionDigits: 2 })} CHF<small>{fr ? "/mois" : "/month"}</small></h2></div><StatusPill status={PINLLM_PRICING.pro.status} locale={locale} /></header>
          <p>{fr ? `Prix cible modifiable. L’option lifetime à ${PINLLM_PRICING.pro.lifetimePriceChf} CHF reste envisagée, mais n’est pas activée.` : `Editable target price. The ${PINLLM_PRICING.pro.lifetimePriceChf} CHF lifetime option remains under consideration and is not active.`}</p>
          <PlanFeatures features={proFeatures} locale={locale} />
          <a href="mailto:contact@mattok.ch?subject=PinLLM%20Pro%20waitlist" className="nb-btn bg-yellow" data-event="Join Waitlist">{fr ? "Rejoindre la liste d’attente" : "Join waitlist"} →</a>
        </article>

        <article className="pricing-card">
          <header><div><span className="eyebrow">PINLLM TEAM</span><h2>{PINLLM_PRICING.team.targetMonthlyRangeChf[0].toLocaleString(numberLocale)}–{PINLLM_PRICING.team.targetMonthlyRangeChf[1].toLocaleString(numberLocale)} CHF<small>{fr ? "/utilisateur/mois" : "/user/month"}</small></h2></div><StatusPill status={PINLLM_PRICING.team.status} locale={locale} /></header>
          <p>{fr ? "Fourchette cible, pas un tarif contractuel. Aucun système de licence équipe n’est encore actif." : "Target range, not a contractual price. No team licensing system is active yet."}</p>
          <PlanFeatures features={teamFeatures} locale={locale} />
          <a href="mailto:contact@mattok.ch?subject=PinLLM%20Team" className="nb-btn bg-card">{fr ? "Nous contacter" : "Contact us"} →</a>
        </article>
        </div>
      </section>

      <section className="marketing-section current-service-pricing">
        <div className="centered-section-copy"><span className="eyebrow">TokRouter today</span><h2>{fr ? "Offres API réellement configurées." : "Currently configured API plans."}</h2><p>{fr ? `Ces offres proviennent de la configuration commerciale réelle et utilisent le checkout Stripe existant. Leur devise est celle enregistrée pour chaque offre dans Stripe, tandis que les prix cibles PinLLM sont affichés en CHF. La marge courante est de ${config.marginPercent} % sur le coût fournisseur exact.` : `These offers come from the real commercial configuration and use the existing Stripe checkout. Their currency is the one stored for each Stripe plan, while PinLLM target prices are shown in CHF. The current margin is ${config.marginPercent}% on exact provider cost.`}</p></div>
        {pricingUnavailable ? (
          <div className="empty-commercial-state" role="alert">
            <StatusPill status="coming-soon" locale={locale} />
            <p>{fr ? "Les offres n’ont pas pu être chargées. Il s’agit d’une erreur temporaire, pas d’une absence d’offre. Réessayez dans un instant ou consultez le statut du service." : "Plans could not be loaded. This is a temporary error, not an absence of plans. Try again shortly or check the service status."}</p>
            <Link href="/status" className="text-link">{fr ? "Voir le statut" : "View status"}</Link>
          </div>
        ) : activePlans.length === 0 ? (
          <div className="empty-commercial-state">
            <StatusPill status="coming-soon" locale={locale} />
            <p>{fr ? "Aucune offre TokRouter n’est ouverte à la souscription pour le moment. L’API reste utilisable avec une clé et un solde de crédits." : "No TokRouter plan is open for subscription right now. The API remains usable with a key and a credit balance."}</p>
            <a href="mailto:contact@mattok.ch?subject=TokRouter%20API" className="text-link">{fr ? "Demander un accès" : "Request access"}</a>
          </div>
        ) : <div className="current-plan-grid">{activePlans.map((plan) => {
          const isCurrent = subscription?.planId === plan.id;
          return <article key={plan.id} className="current-plan-card"><header><h3>{plan.name}</h3>{isCurrent && <StatusPill status="available" locale={locale} />}</header>{plan.description && <p>{fr ? plan.description : "A currently configured TokRouter API plan."}</p>}<strong>{(plan.priceCents / 100).toLocaleString(numberLocale, { style: "currency", currency: plan.currency.toUpperCase() })}<small>{fr ? "/mois" : "/month"}</small></strong><span>{Number(plan.creditsPerMonth).toLocaleString(numberLocale)} {fr ? "crédits inclus" : "credits included"}</span>{!session ? <Link href="/register?next=/pricing" className="nb-btn bg-blue">{fr ? "Créer un compte" : "Create account"}</Link> : isCurrent ? <span className="current-plan-label">{fr ? "Offre actuelle" : "Current plan"}</span> : <SubscribeButton planId={plan.id} label={fr ? "Choisir cette offre" : "Choose this plan"} variant="subscribe" genericErrorLabel={fr ? "La souscription a échoué. Réessayez." : "Subscription failed. Please try again."} networkErrorLabel={fr ? "Connexion impossible. Vérifiez votre réseau." : "Could not connect. Check your network."} />}</article>;
        })}</div>}
      </section>

      {/* Les offres d'équipe ont leur propre section : leur prix s'entend par
          siège, et leur mettre le même bouton « choisir » qu'un abonnement
          personnel laisserait croire qu'on y souscrit seul, à ce tarif-là.
          Elles mènent à la candidature, pas au paiement. */}
      {teamPlans.length > 0 && (
        <section className="marketing-section" aria-label={fr ? "Offres équipe" : "Team plans"}>
          <div className="centered-section-copy">
            <span className="eyebrow">{fr ? "Pour les équipes" : "For teams"}</span>
            <h2>{fr ? "Une cagnotte, plusieurs personnes." : "One pool, several people."}</h2>
            <p>
              {fr
                ? "Les offres d’équipe se tarifient par siège : la cagnotte est commune et chaque membre peut recevoir un plafond mensuel. Une équipe ne s’ouvre pas en libre service — vous déposez une demande, nous répondons."
                : "Team plans are priced per seat: the credit pool is shared and each member can be given a monthly cap. Teams are not self-serve — you apply, and we get back to you."}
            </p>
          </div>
          <div className="current-plan-grid">
            {teamPlans.map((plan) => (
              <article key={plan.id} className="current-plan-card">
                <header><h3>{plan.name}</h3></header>
                {plan.description && <p>{plan.description}</p>}
                <strong>
                  {(plan.priceCents / 100).toLocaleString(numberLocale, {
                    style: "currency",
                    currency: plan.currency.toUpperCase(),
                  })}
                  <small>{fr ? "/siège/mois" : "/seat/month"}</small>
                </strong>
                <span>
                  {Number(plan.creditsPerMonth).toLocaleString(numberLocale)}{" "}
                  {fr ? "crédits par siège" : "credits per seat"}
                </span>
                <Link href="/teams/manage" className="nb-btn bg-blue">
                  {fr ? "Demander une équipe" : "Apply for a team"}
                </Link>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="marketing-section pricing-disclosure"><h2>{fr ? "Ce qui n’est pas inclus dans le checkout actuel." : "What the current checkout does not include."}</h2><div><p><strong>PinLLM Pro / Team</strong><span>{fr ? "Non disponibles à l’achat." : "Not available for purchase."}</span></p><p><strong>BYOK / Local routing</strong><span>{fr ? "Non implémentés." : "Not implemented."}</span></p><p><strong>Budget controls</strong><span>{fr ? "Non implémentés." : "Not implemented."}</span></p><p><strong>Automatic fallback</strong><span>{fr ? "Non implémenté." : "Not implemented."}</span></p></div></section>
    </main>
  );
}

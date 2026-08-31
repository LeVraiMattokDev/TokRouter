import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { CapabilityGrid, ProductPageHero, type Capability } from "@/components/marketing/product-page";
import { ApplyTeamForm } from "@/components/teams/apply-team-form";
import { formatNumber, numberLocale } from "@/lib/numbers";
import { getActivePlans } from "@/lib/pricing";
import { PRODUCT_STATUS } from "@/lib/product-marketing";
import { getSession } from "@/lib/session";
import { getMyTeamApplication } from "@/lib/team-actions";
import { getTeamMembership } from "@/lib/teams";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const fr = locale === "fr";
  const description = fr
    ? "Une cagnotte de crédits commune, des rôles, des invitations par lien et un plafond mensuel par membre. Tarif par siège, ouverture sur candidature."
    : "One shared credit pool, roles, invite links and a monthly cap per member. Priced per seat, opened by application.";
  return {
    // Le titre suit la locale comme la description : « Équipes | TokRouter »
    // était servi tel quel aux visiteurs anglophones, jusque dans l'onglet du
    // navigateur et les résultats de recherche.
    //
    // Sans suffixe de marque non plus : la mise en page racine applique déjà
    // `template: "%s | TokRouter + PinLLM"`. L'ajouter ici donnait
    // « Équipes | TokRouter | TokRouter + PinLLM ». Les autres pages portent
    // encore ce doublon, à reprendre d'un seul tenant.
    title: fr ? "Équipes" : "Teams",
    description,
    alternates: { canonical: locale === "fr" ? "/teams" : `/${locale}/teams` },
    openGraph: {
      title: "TokRouter for teams",
      description,
      images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }],
    },
    twitter: { card: "summary_large_image", title: "TokRouter for teams", description, images: ["/og.png"] },
  };
}

/** Nombre de sièges de l'exemple chiffré. Un tarif par siège ne se lit pas
 *  d'un coup d'œil : montrer une addition concrète évite le calcul mental. */
const EXAMPLE_SEATS = 5;

export default async function TeamsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  const t = await getTranslations("teams");

  // Une panne de base ne doit pas rendre la page inaccessible : le contenu
  // explicatif vaut d'être lu même sans le catalogue.
  const [session, plansResult] = await Promise.all([
    getSession().catch(() => null),
    getActivePlans("team").then(
      (data) => ({ ok: true as const, data }),
      () => ({ ok: false as const, data: [] }),
    ),
  ]);
  const teamPlans = plansResult.data;

  const [membership, application] = session
    ? await Promise.all([
        getTeamMembership(session.user.id).catch(() => null),
        getMyTeamApplication().catch(() => null),
      ])
    : [null, null];

  // Le bouton principal mène là où la personne peut réellement agir : ouvrir
  // son équipe, reprendre sa candidature, ou d'abord créer un compte.
  const primary = membership
    ? { href: "/teams/manage", label: fr ? "Ouvrir mon équipe" : "Open my team" }
    : session
      ? { href: "/teams#postuler", label: fr ? "Déposer une demande" : "Apply" }
      : { href: "/register?next=/teams", label: fr ? "Créer un compte" : "Create an account" };

  const capabilities: readonly Capability[] = [
    {
      name: fr ? "Cagnotte commune" : "Shared credit pool",
      description: fr
        ? "Un seul solde pour toute l’équipe. Des crédits nominatifs seraient perdus dès qu’une personne part en congé."
        : "One balance for the whole team. Per-person credits would be stranded the moment someone goes on leave.",
      status: "available",
    },
    {
      name: fr ? "Plafond mensuel par membre" : "Monthly cap per member",
      description: fr
        ? "Facultatif, et réglable à tout moment. Il limite une personne sans immobiliser de crédits pour elle."
        : "Optional and adjustable at any time. It limits a person without setting credits aside for them.",
      status: "available",
    },
    {
      name: fr ? "Rôles" : "Roles",
      description: fr
        ? "Propriétaire, administrateur, membre, observateur. Un observateur consulte l’équipe sans pouvoir dépenser la cagnotte."
        : "Owner, admin, member, viewer. A viewer sees the team without being able to spend the pool.",
      status: "available",
    },
    {
      name: fr ? "Invitations par lien" : "Invite links",
      description: fr
        ? "Un lien à usage unique, valable quatorze jours. Aucun e-mail requis, le code n’est jamais stocké en clair."
        : "A single-use link valid for fourteen days. No email required, and the code is never stored in clear.",
      status: "available",
    },
    {
      name: fr ? "Journal d’audit" : "Audit log",
      description: fr
        ? "Qui a invité, retiré, changé un rôle ou ajusté un plafond. Aucun contenu de conversation n’y figure."
        : "Who invited, removed, changed a role or adjusted a cap. No conversation content is recorded.",
      status: PRODUCT_STATUS.auditLogs,
    },
    {
      name: fr ? "Facturation au siège" : "Per-seat billing",
      description: fr
        ? "Une arrivée ou un départ ajuste la quantité facturée au prorata, sans second abonnement."
        : "A join or a leave adjusts the billed quantity pro rata, with no second subscription.",
      status: "beta",
      note: fr
        ? "Le passage en caisse n’a pas encore tourné contre un compte Stripe réel."
        : "Checkout has not yet run against a real Stripe account.",
    },
    {
      name: fr ? "Espaces de travail partagés" : "Shared workspaces",
      description: fr
        ? "Partage des contextes, compétences et serveurs MCP dans l’application PinLLM."
        : "Sharing contexts, skills and MCP servers inside the PinLLM app.",
      status: "coming-soon",
    },
    {
      name: fr ? "Analyses d’équipe" : "Team analytics",
      description: fr
        ? "Consommation par membre et par modèle sur la durée, au-delà du mois en cours."
        : "Spend per member and per model over time, beyond the current month.",
      status: "coming-soon",
    },
  ];

  return (
    <main className="marketing-page product-detail-page">
      <ProductPageHero
        eyebrow={fr ? "TokRouter pour les équipes" : "TokRouter for teams"}
        title={fr ? "Un budget commun, des accès nominatifs." : "One shared budget, named access."}
        description={
          fr
            ? "Une équipe partage une cagnotte de crédits, distribue des rôles, invite par lien et fixe un plafond mensuel par personne — le tout tracé dans un journal d’audit. Le tarif se compte par siège, et une équipe s’ouvre sur demande, pas en libre service."
            : "A team shares one credit pool, hands out roles, invites by link and sets a monthly cap per person — all recorded in an audit log. Pricing is per seat, and a team opens on request rather than self-serve."
        }
        status={PRODUCT_STATUS.teams}
        locale={locale}
        primary={primary}
        secondary={{ href: "/pricing", label: fr ? "Offres individuelles" : "Individual plans" }}
      />

      <CapabilityGrid
        title={fr ? "Ce qu’une équipe vous donne." : "What a team gives you."}
        intro={
          fr
            ? "Chaque ligne indique son état réel aujourd’hui, sans anticiper sur ce qui reste à livrer."
            : "Each line states where it actually stands today, without anticipating what is still to come."
        }
        capabilities={capabilities}
        locale={locale}
      />

      {/* Tarifs. Le « par siège » est répété trois fois — sur le prix, sur les
          crédits, puis dans une addition concrète — parce que c'est
          exactement le point qu'on lit de travers une fois sur deux. */}
      <section className="marketing-section" aria-label={fr ? "Offres équipe" : "Team plans"}>
        <div className="centered-section-copy">
          <span className="eyebrow">{fr ? "Tarifs" : "Pricing"}</span>
          <h2>{fr ? "Un tarif par siège, des crédits par siège." : "One price per seat, credits per seat."}</h2>
          <p>
            {fr
              ? "Chaque siège ajoute son montant et ses crédits à l’équipe. Les crédits atterrissent dans la cagnotte commune : personne n’a de réserve personnelle, et rien ne dort chez un membre inactif."
              : "Each seat adds its amount and its credits to the team. Credits land in the shared pool: nobody holds a personal reserve, and nothing sits idle with an inactive member."}
          </p>
        </div>

        {!plansResult.ok ? (
          <p className="mt-6 text-center text-sm text-muted">
            {fr
              ? "Le catalogue est momentanément indisponible. La demande ci-dessous reste ouverte."
              : "The catalogue is temporarily unavailable. The form below still works."}
          </p>
        ) : teamPlans.length === 0 ? (
          <p className="mt-6 text-center text-sm text-muted">
            {fr
              ? "Aucune offre d’équipe n’est publiée pour le moment. Décrivez votre besoin ci-dessous, nous revenons vers vous avec une proposition."
              : "No team plan is published yet. Describe your needs below and we will come back to you with a proposal."}
          </p>
        ) : (
          <div className="current-plan-grid">
            {teamPlans.map((plan) => {
              const perSeat = plan.priceCents / 100;
              const creditsPerSeat = Number(plan.creditsPerMonth);
              const money = (value: number) =>
                value.toLocaleString(numberLocale(locale), {
                  style: "currency",
                  currency: plan.currency.toUpperCase(),
                });
              return (
                <article key={plan.id} className="current-plan-card">
                  <header>
                    <h3>{plan.name}</h3>
                  </header>
                  {plan.description && <p>{plan.description}</p>}
                  <strong>
                    {money(perSeat)}
                    <small>{fr ? " / siège / mois" : " / seat / month"}</small>
                  </strong>
                  <span>
                    {formatNumber(creditsPerSeat, locale, 0)}{" "}
                    {fr ? "crédits par siège et par mois" : "credits per seat per month"}
                  </span>

                  {/* L'addition, faite pour la personne qui lit : un tarif par
                      siège devient concret dès qu'on voit un total. */}
                  <div className="nb-flat mb-4 space-y-1 p-3 text-xs">
                    <p className="font-medium">
                      {fr
                        ? `Exemple pour ${EXAMPLE_SEATS} sièges`
                        : `Example for ${EXAMPLE_SEATS} seats`}
                    </p>
                    <p className="flex justify-between gap-2 text-muted">
                      <span>{fr ? "Par mois" : "Per month"}</span>
                      <span className="font-mono">{money(perSeat * EXAMPLE_SEATS)}</span>
                    </p>
                    <p className="flex justify-between gap-2 text-muted">
                      <span>{fr ? "Crédits dans la cagnotte" : "Credits in the pool"}</span>
                      <span className="font-mono">
                        {formatNumber(creditsPerSeat * EXAMPLE_SEATS, locale, 0)}
                      </span>
                    </p>
                  </div>

                  <Link href="/teams#postuler" className="nb-btn bg-blue">
                    {fr ? "Demander cette offre" : "Request this plan"}
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Candidature. Sur la page, pas derrière un lien : c'est l'action que
          la page entière prépare. */}
      <section id="postuler" className="marketing-section" aria-label={fr ? "Demande d’ouverture" : "Application"}>
        <div className="centered-section-copy">
          <span className="eyebrow">{fr ? "Ouverture" : "Getting started"}</span>
          <h2>{fr ? "Une équipe s’ouvre sur demande." : "A team opens on request."}</h2>
          <p>
            {fr
              ? "Une équipe porte un abonnement facturé au siège et une cagnotte partagée : son ouverture est une décision, pas un bouton. Décrivez votre entreprise et votre usage, nous répondons rapidement. Si c’est accepté, l’équipe est créée immédiatement et vous en êtes propriétaire."
              : "A team carries a per-seat subscription and a shared pool, so opening one is a decision rather than a button. Describe your company and your use case and we will get back to you shortly. If it is approved, the team is created right away and you own it."}
          </p>
        </div>

        <div className="mx-auto mt-8 w-full max-w-4xl">
          {membership ? (
            <div className="nb-card space-y-3 p-5">
              <h3 className="font-semibold">
                {fr ? "Vous avez déjà une équipe." : "You already have a team."}
              </h3>
              <p className="text-sm leading-relaxed text-muted">
                {fr
                  ? `Vous appartenez à « ${membership.teamName} ». Une personne ne peut appartenir qu’à une seule équipe : sans cette règle, on ne saurait pas quelle cagnotte débiter.`
                  : `You belong to “${membership.teamName}”. A person can only belong to one team: without that rule, there would be no telling which pool to debit.`}
              </p>
              <Link href="/teams/manage" className="nb-btn bg-blue inline-flex">
                {fr ? "Gérer mon équipe" : "Manage my team"}
              </Link>
            </div>
          ) : !session ? (
            <div className="nb-card space-y-3 p-5">
              <h3 className="font-semibold">
                {fr ? "Créez d’abord un compte." : "Create an account first."}
              </h3>
              <p className="text-sm leading-relaxed text-muted">
                {fr
                  ? "La demande est rattachée à votre compte : c’est lui qui deviendra propriétaire de l’équipe si elle est acceptée."
                  : "The application is tied to your account: it becomes the owner of the team if it is approved."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link href="/register?next=/teams" className="nb-btn bg-blue inline-flex">
                  {fr ? "Créer un compte" : "Create an account"}
                </Link>
                <Link href="/login" className="nb-btn inline-flex">
                  {fr ? "Se connecter" : "Log in"}
                </Link>
              </div>
            </div>
          ) : (
            <ApplyTeamForm
              application={
                application
                  ? {
                      status: application.status as "pending" | "approved" | "rejected",
                      companyName: application.companyName,
                      reviewNote: application.reviewNote,
                      createdAt: application.createdAt.toLocaleDateString(locale),
                    }
                  : null
              }
              labels={{
                applyHeading: t("applyHeading"),
                applyHint: t("applyHint"),
                applySubmit: t("applySubmit"),
                companyLabel: t("companyLabel"),
                companyPlaceholder: t("companyPlaceholder"),
                websiteLabel: t("websiteLabel"),
                websitePlaceholder: t("websitePlaceholder"),
                contactLabel: t("contactLabel"),
                contactPlaceholder: t("contactPlaceholder"),
                sizeLabel: t("sizeLabel"),
                sizePlaceholder: t("sizePlaceholder"),
                seatsLabel: t("seatsLabel"),
                seatsPlaceholder: t("seatsPlaceholder"),
                seatsHint: t("seatsHint"),
                useCaseLabel: t("useCaseLabel"),
                useCasePlaceholder: t("useCasePlaceholder"),
                pendingHeading: t("pendingHeading"),
                pendingHint: t("pendingHint"),
                rejectedHeading: t("rejectedHeading"),
                joinHeading: t("joinHeading"),
                joinHint: t("joinHint"),
                joinLink: t("joinLink"),
                errorGeneric: t("errorGeneric"),
                errorCompanyRequired: t("errorCompanyRequired"),
                errorUseCaseTooShort: t("errorUseCaseTooShort"),
                errorAlreadyPending: t("errorAlreadyPending"),
                errorAlreadyInATeam: t("errorAlreadyInATeam"),
              }}
            />
          )}
        </div>
      </section>
    </main>
  );
}

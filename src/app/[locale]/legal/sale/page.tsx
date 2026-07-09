import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title:
      locale === "fr"
        ? "CGV – TokRouter"
        : "Terms of Sale – TokRouter",
  };
}

export default async function SalePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isFr = locale === "fr";

  return (
    <div className="min-h-screen max-w-3xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-black mb-2">
        {isFr
          ? "Conditions Générales de Vente"
          : "Terms of Sale"}
      </h1>
      <p className="text-sm text-muted font-medium mb-10">
        {isFr
          ? "Dernière mise à jour : 15 juillet 2025"
          : "Last updated: July 15, 2025"}
      </p>

      {/* 1. Plans and Pricing */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-yellow px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "1. Offres et tarifs" : "1. Plans and Pricing"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter propose plusieurs formules d&apos;abonnement (ci-après les
              « Plans ») dont le détail — prix en euros, nombre de crédits
              mensuels inclus, fonctionnalités associées — est consultable sur
              la page de souscription du Site (<em>/subscribe</em>).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Chaque Plan donne droit à un certain nombre de crédits mensuels.
              Un (1) crédit correspond à une valeur d&apos;un (1) dollar américain
              (USD) de consommation de modèles d&apos;IA via la plateforme TokRouter,
              calculée selon les tarifs en vigueur des fournisseurs de modèles
              (tels qu&apos;agrégés par OpenRouter).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Les prix affichés sont en euros (€), toutes taxes comprises (TTC).
              TokRouter se réserve le droit de proposer des offres
              promotionnelles temporaires dont les conditions spécifiques seront
              précisées au moment de l&apos;offre.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter offers several subscription plans (hereinafter the
              &quot;Plans&quot;) whose details — price in euros, number of monthly credits
              included, associated features — are available on the Site&apos;s
              subscription page (<em>/subscribe</em>).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Each Plan entitles the User to a certain number of monthly credits.
              One (1) credit corresponds to a value of one (1) US dollar (USD) of
              AI model consumption via the TokRouter platform, calculated
              according to the applicable rates of model providers (as aggregated
              by OpenRouter).
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Displayed prices are in euros (€), inclusive of all taxes (TTC).
              TokRouter reserves the right to offer temporary promotional offers
              whose specific conditions will be specified at the time of the
              offer.
            </p>
          </>
        )}
      </section>

      {/* 2. Subscription and Payment */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-blue px-2 inline-block border-2 border-ink rounded-md">
          {isFr
            ? "2. Souscription et paiement"
            : "2. Subscription and Payment"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              La souscription à un Plan s&apos;effectue en ligne sur le Site. Le
              paiement est traité exclusivement par Stripe, prestataire de
              services de paiement certifié PCI-DSS niveau 1. TokRouter ne
              stocke ni ne traite directement les données de carte bancaire.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              En souscrivant à un Plan, l&apos;Utilisateur autorise Stripe à
              débiter le montant correspondant selon la périodicité choisie
              (mensuelle ou annuelle). La souscription n&apos;est définitive
              qu&apos;après confirmation du paiement par Stripe.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              L&apos;Utilisateur garantit disposer des autorisations nécessaires
              pour utiliser le moyen de paiement fourni. En cas de rejet de
              paiement, l&apos;accès aux fonctionnalités payantes du Service sera
              suspendu jusqu&apos;à régularisation.
            </p>
            <div className="nb-card p-4 bg-blue mt-4">
              <p className="font-bold text-sm">
                {isFr
                  ? "Les paiements sont sécurisés par Stripe. TokRouter ne conserve aucune donnée de carte bancaire sur ses serveurs."
                  : "Payments are secured by Stripe. TokRouter does not retain any credit card data on its servers."}
              </p>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Subscription to a Plan is carried out online on the Site. Payment
              is processed exclusively by Stripe, a payment service provider
              certified PCI-DSS Level 1. TokRouter neither stores nor directly
              processes credit card data.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              By subscribing to a Plan, the User authorizes Stripe to debit the
              corresponding amount according to the chosen periodicity (monthly
              or annual). The subscription is only final after payment
              confirmation by Stripe.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              The User warrants that they have the necessary authorizations to
              use the payment method provided. In the event of payment rejection,
              access to the Service&apos;s paid features will be suspended until
              regularization.
            </p>
            <div className="nb-card p-4 bg-blue mt-4">
              <p className="font-bold text-sm">
                {isFr
                  ? "Les paiements sont sécurisés par Stripe. TokRouter ne conserve aucune donnée de carte bancaire sur ses serveurs."
                  : "Payments are secured by Stripe. TokRouter does not retain any credit card data on its servers."}
              </p>
            </div>
          </>
        )}
      </section>

      {/* 3. Renewal and Cancellation */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-pink px-2 inline-block border-2 border-ink rounded-md">
          {isFr
            ? "3. Renouvellement et résiliation"
            : "3. Renewal and Cancellation"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Les abonnements sont souscrits pour une durée déterminée (mensuelle
              ou annuelle) et sont renouvelés automatiquement à chaque échéance,
              sauf résiliation par l&apos;Utilisateur avant la date de
              renouvellement.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              La résiliation peut être effectuée à tout moment depuis l&apos;espace
              personnel de l&apos;Utilisateur (section « Paramètres » ou «
              Abonnement »). La résiliation prend effet à la fin de la période
              d&apos;abonnement en cours. Aucun remboursement au prorata n&apos;est
              effectué pour la période restante.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              En cas de résiliation, l&apos;Utilisateur conserve l&apos;accès au Service
              jusqu&apos;à la fin de la période payée. Les crédits non utilisés à
              cette date sont perdus.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Subscriptions are taken out for a fixed term (monthly or annual)
              and are automatically renewed at each due date, unless terminated
              by the User before the renewal date.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Cancellation may be carried out at any time from the User&apos;s
              account settings (&quot;Settings&quot; or &quot;Subscription&quot; section).
              Cancellation takes effect at the end of the current subscription
              period. No pro-rata refund is made for the remaining period.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Upon cancellation, the User retains access to the Service until
              the end of the paid period. Unused credits at that date are
              forfeited.
            </p>
          </>
        )}
      </section>

      {/* 4. Absence de droit de rétractation */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-green px-2 inline-block border-2 border-ink rounded-md">
          {isFr
            ? "4. Absence de droit de rétractation"
            : "4. No Right of Withdrawal"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              S&apos;agissant de la fourniture de services numériques et de crédits d&apos;utilisation immédiate, et conformément au droit suisse, aucun droit de rétractation ne s&apos;applique après l&apos;achat.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Toute commande de Plan ou de recharge de crédits est ferme, définitive et non remboursable.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Since the Service provides digital services and credits for immediate use, and in accordance with Swiss law, there is no right of withdrawal after purchase.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Every Plan subscription or credit top-up is final and non-refundable.
            </p>
          </>
        )}
      </section>

      {/* 5. Politique de remboursement */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-yellow px-2 inline-block border-2 border-ink rounded-md">
          {isFr
            ? "5. Politique de remboursement"
            : "5. Politique de remboursement"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Les paiements effectués sont fermes, définitifs et non remboursables. Aucun remboursement ne sera accordé pour les plans d&apos;abonnement en cours ou les crédits achetés à la carte.
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-2">
              <li>
                <strong>Rétrogradation (downgrade) :</strong> en cas de passage
                d&apos;un Plan supérieur à un Plan inférieur, aucun remboursement ni
                avoir n&apos;est accordé. Le nouveau tarif s&apos;applique au prochain renouvellement.
              </li>
              <li>
                <strong>Surclassement (upgrade) :</strong> en cas de passage
                d&apos;un Plan inférieur à un Plan supérieur, le montant déjà payé
                pour la période en cours est déduit au prorata temporis du prix
                du nouveau Plan.
              </li>
              <li>
                <strong>Crédits supplémentaires :</strong> l&apos;achat de packs de
                crédits additionnels est définitif et non remboursable.
              </li>
            </ul>
            <p className="mb-3 font-medium leading-relaxed">
              Toute demande d&apos;assistance ou de réclamation concernant la facturation doit être adressée par écrit à{" "}
              <a
                href="mailto:contact@mattok.ch"
                className="underline font-bold hover:bg-yellow"
              >
                contact@mattok.ch
              </a>.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Payments made are final and non-refundable. No refund will be granted for active subscription plans or credits purchased.
            </p>
            <ul className="list-disc pl-6 mb-3 font-medium leading-relaxed space-y-2">
              <li>
                <strong>Downgrade:</strong> when switching from a higher Plan to
                a lower Plan, no refund or credit is granted. The new rate applies at the
                next renewal.
              </li>
              <li>
                <strong>Upgrade:</strong> when switching from a lower Plan to a
                higher Plan, the amount already paid for the current period is
                deducted on a pro-rata temporis basis.
              </li>
              <li>
                <strong>Additional credits:</strong> the purchase of additional
                credit packs is final and non-refundable.
              </li>
            </ul>
            <p className="mb-3 font-medium leading-relaxed">
              Any support or billing inquiries must be submitted in writing to{" "}
              <a
                href="mailto:contact@mattok.ch"
                className="underline font-bold hover:bg-yellow"
              >
                contact@mattok.ch
              </a>.
            </p>
          </>
        )}
      </section>

      {/* 6. Credit System */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-blue px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "6. Système de crédits" : "6. Credit System"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Chaque Plan inclut une allocation mensuelle de crédits, dont le
              nombre est précisé dans la description du Plan. Un (1) crédit
              équivaut à un (1) dollar américain (USD) de valeur d&apos;utilisation
              des modèles d&apos;IA.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              La consommation de crédits est calculée en temps réel en fonction
              des tarifs des fournisseurs de modèles, convertis en USD puis en
              crédits. TokRouter affiche la consommation dans l&apos;interface
              Utilisateur avec un léger décalage technique inhérent aux
              systèmes de comptabilisation asynchrone.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Les crédits mensuels non consommés à la fin de la période de
              facturation ne sont pas reportés sur la période suivante, sauf
              indication contraire explicite dans la description du Plan.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Des crédits additionnels peuvent être achetés séparément
              (« packs de crédits »). Ces crédits additionnels n&apos;expirent pas
              tant que le compte reste actif.
            </p>
            <div className="nb-card p-4 bg-blue mt-4">
              <p className="font-bold text-sm">
                {isFr
                  ? "La valeur en USD des crédits est fixe (1 crédit = 1 USD), mais le pouvoir d'achat en tokens de modèles d'IA peut varier en fonction des tarifs des fournisseurs tiers, sur lesquels TokRouter n'a aucun contrôle."
                  : "The USD value of credits is fixed (1 credit = 1 USD), but the purchasing power in terms of AI model tokens may vary according to third-party provider pricing, over which TokRouter has no control."}
              </p>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Each Plan includes a monthly credit allocation, the number of which
              is specified in the Plan description. One (1) credit equals one (1)
              US dollar (USD) of AI model usage value.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Credit consumption is calculated in real time based on model
              provider rates, converted to USD then to credits. TokRouter
              displays consumption in the User interface with a slight technical
              lag inherent to asynchronous accounting systems.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Unused monthly credits at the end of the billing period are not
              carried forward to the next period, unless explicitly stated
              otherwise in the Plan description.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Additional credits may be purchased separately (&quot;credit packs&quot;).
              These additional credits do not expire as long as the account
              remains active.
            </p>
            <div className="nb-card p-4 bg-blue mt-4">
              <p className="font-bold text-sm">
                {isFr
                  ? "La valeur en USD des crédits est fixe (1 crédit = 1 USD), mais le pouvoir d'achat en tokens de modèles d'IA peut varier en fonction des tarifs des fournisseurs tiers, sur lesquels TokRouter n'a aucun contrôle."
                  : "The USD value of credits is fixed (1 credit = 1 USD), but the purchasing power in terms of AI model tokens may vary according to third-party provider pricing, over which TokRouter has no control."}
              </p>
            </div>
          </>
        )}
      </section>

      {/* 7. Price Changes */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-pink px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "7. Modification des prix" : "7. Price Changes"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter se réserve le droit de modifier les prix de ses Plans à
              tout moment. Toute modification tarifaire sera communiquée aux
              Utilisateurs concernés par email au moins trente (30) jours avant
              son entrée en vigueur.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              En cas de modification tarifaire, l&apos;Utilisateur dispose de la
              faculté de résilier son abonnement avant la date d&apos;entrée en
              vigueur du nouveau tarif. À défaut de résiliation, le nouveau
              tarif s&apos;appliquera au prochain renouvellement.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Les baisses de prix s&apos;appliquent automatiquement au prochain
              renouvellement, sans démarche requise de la part de
              l&apos;Utilisateur.
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              TokRouter reserves the right to modify the prices of its Plans at
              any time. Any price change will be communicated to affected Users
              by email at least thirty (30) days before it takes effect.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              In the event of a price change, the User may cancel their
              subscription before the effective date of the new pricing. Failing
              cancellation, the new rate will apply at the next renewal.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              Price reductions apply automatically at the next renewal, with no
              action required from the User.
            </p>
          </>
        )}
      </section>

      {/* 8. Payment Security */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-green px-2 inline-block border-2 border-ink rounded-md">
          {isFr
            ? "8. Sécurité des paiements"
            : "8. Payment Security"}
        </h2>
        {isFr ? (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              Toutes les transactions sont sécurisées par le protocole TLS
              (Transport Layer Security) et traitées par Stripe, prestataire
              certifié PCI-DSS niveau 1. TokRouter ne collecte ni ne stocke
              les numéros de carte bancaire, les cryptogrammes visuels (CVV) ou
              les dates d&apos;expiration.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              L&apos;Utilisateur est seul responsable de la sécurisation de son
              environnement de navigation et de son appareil. TokRouter ne
              saurait être tenue responsable des conséquences d&apos;une
              compromission du moyen de paiement imputable à l&apos;Utilisateur.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              En cas d&apos;utilisation frauduleuse d&apos;un moyen de paiement,
              l&apos;Utilisateur est invité à contacter immédiatement sa banque et
              à informer TokRouter à l&apos;adresse{" "}
              <a
                href="mailto:contact@mattok.ch"
                className="underline font-bold hover:bg-yellow"
              >
                contact@mattok.ch
              </a>
              .
            </p>
          </>
        ) : (
          <>
            <p className="mb-3 font-medium leading-relaxed">
              All transactions are secured by the TLS (Transport Layer Security)
              protocol and processed by Stripe, a PCI-DSS Level 1 certified
              provider. TokRouter does not collect or store credit card numbers,
              visual cryptograms (CVV), or expiration dates.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              The User is solely responsible for securing their browsing
              environment and device. TokRouter shall not be held liable for the
              consequences of a compromise of the payment method attributable to
              the User.
            </p>
            <p className="mb-3 font-medium leading-relaxed">
              In the event of fraudulent use of a payment method, the User is
              invited to immediately contact their bank and inform TokRouter at{" "}
              <a
                href="mailto:contact@mattok.ch"
                className="underline font-bold hover:bg-yellow"
              >
                contact@mattok.ch
              </a>
              .
            </p>
          </>
        )}
      </section>

      {/* 9. Contact */}
      <section className="mb-10">
        <h2 className="text-xl font-black mb-3 bg-yellow px-2 inline-block border-2 border-ink rounded-md">
          {isFr ? "9. Contact" : "9. Contact"}
        </h2>
        {isFr ? (
          <div className="nb-card p-5 bg-card">
            <p className="font-medium leading-relaxed mb-2">
              Pour toute question relative aux présentes CGV, à votre
              abonnement ou à votre facturation :
            </p>
            <ul className="font-medium leading-relaxed space-y-1">
              <li>
                <strong>Email :</strong>{" "}
                <a
                  href="mailto:contact@mattok.ch"
                  className="underline hover:bg-yellow"
                >
                  contact@mattok.ch
                </a>
              </li>
              <li>
                <strong>Adresse postale :</strong> PinStudio, Route de la Crête Blanche 28A Granges 3977, Suisse
              </li>
            </ul>
          </div>
        ) : (
          <div className="nb-card p-5 bg-card">
            <p className="font-medium leading-relaxed mb-2">
              For any questions regarding these Terms of Sale, your subscription,
              or your billing:
            </p>
            <ul className="font-medium leading-relaxed space-y-1">
              <li>
                <strong>Email:</strong>{" "}
                <a
                  href="mailto:contact@mattok.ch"
                  className="underline hover:bg-yellow"
                >
                  contact@mattok.ch
                </a>
              </li>
              <li>
                <strong>Postal address:</strong> PinStudio, Route de la Crête Blanche 28A Granges 3977, Switzerland
              </li>
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

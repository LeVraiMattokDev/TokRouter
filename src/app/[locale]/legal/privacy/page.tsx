import { setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { getRetentionMonths } from "@/lib/settings";

/**
 * Les durées annoncées ici sont celles réellement appliquées par la purge
 * (`src/lib/maintenance.ts`), lues depuis les réglages d'administration.
 * Elles étaient auparavant écrites en dur dans cette page alors qu'aucune
 * purge n'existait : le texte pouvait donc affirmer une durée que rien ne
 * faisait respecter.
 */
function formatMonths(months: number, isFr: boolean): string {
  if (months % 12 === 0) {
    const years = months / 12;
    if (isFr) return years === 1 ? "1 an" : `${years} ans`;
    return years === 1 ? "1 year" : `${years} years`;
  }
  return isFr ? `${months} mois` : `${months} months`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title:
      locale === "fr"
        ? "Politique de confidentialité – TokRouter"
        : "Privacy Policy – TokRouter",
  };
}

export default async function PrivacyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isFr = locale === "fr";
  const retention = await getRetentionMonths();

  return (
    <div className="legal-document min-h-screen max-w-3xl mx-auto px-6 py-16 prose-chat">
      <h1 className="text-3xl font-semibold !mb-8">
        {isFr
          ? "Politique de confidentialité"
          : "Privacy Policy"}
      </h1>
      <p className="text-muted font-medium mb-8">
        {isFr
          ? "Dernière mise à jour : 9 juillet 2026"
          : "Last updated: July 9, 2026"}
      </p>

      {/* 1. Responsable de traitement */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr
            ? "1. Responsable de traitement"
            : "1. Data Controller"}
        </h2>
        <p>
          {isFr
            ? "Le responsable de traitement est PinStudio, pour le projet TokRouter, basé en Suisse. Adresse : Route de la Crête Blanche 28A Granges 3977, Suisse."
            : "The data controller is PinStudio, for the TokRouter project, based in Switzerland. Address: Route de la Crête Blanche 28A Granges 3977, Switzerland."}
        </p>
        <p className="mt-2">
          {isFr
            ? "Contact : contact@mattok.ch"
            : "Contact: contact@mattok.ch"}
        </p>
      </section>

      {/* 2. Données collectées */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr
            ? "2. Données collectées"
            : "2. Data Collected"}
        </h2>
        <ul className="list-square pl-5 space-y-2">
          <li>
            <strong>{isFr ? "Données de compte" : "Account data"}</strong>
            {" : "}
            {isFr
              ? "nom, adresse email, mot de passe (hashé)."
              : "name, email address, password (hashed)."}
          </li>
          <li>
            <strong>{isFr ? "Données de paiement" : "Payment data"}</strong>
            {" : "}
            {isFr
              ? "traitées exclusivement par Stripe. TokRouter ne stocke aucun numéro de carte bancaire."
              : "processed exclusively by Stripe. TokRouter does not store any credit card numbers."}
          </li>
          <li>
            <strong>{isFr ? "Données d'utilisation" : "Usage data"}</strong>
            {" : "}
            {isFr
              ? "conversations avec l'IA, requêtes API, logs de consommation de crédits, modèles utilisés."
              : "AI conversations, API requests, credit consumption logs, models used."}
          </li>
          <li>
            <strong>{isFr ? "Données techniques" : "Technical data"}</strong>
            {" : "}
            {isFr
              ? "adresse IP, type de navigateur, pages consultées, durée des sessions."
              : "IP address, browser type, pages viewed, session duration."}
          </li>
        </ul>
      </section>

      {/* 3. Finalités et bases légales */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr
            ? "3. Finalités et bases légales"
            : "3. Purposes and Legal Bases"}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border border-ink">
            <thead>
              <tr className="bg-yellow">
                <th className="p-2 text-left font-semibold">
                  {isFr ? "Finalité" : "Purpose"}
                </th>
                <th className="p-2 text-left font-semibold">
                  {isFr ? "Base légale" : "Legal Basis"}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-ink/20">
                <td className="p-2">
                  {isFr
                    ? "Fourniture du service (chat, API)"
                    : "Service provision (chat, API)"}
                </td>
                <td className="p-2">
                  {isFr ? "Exécution du contrat" : "Contract performance"}
                </td>
              </tr>
              <tr className="border-t border-ink/20">
                <td className="p-2">
                  {isFr ? "Facturation et paiement" : "Billing and payment"}
                </td>
                <td className="p-2">
                  {isFr ? "Exécution du contrat" : "Contract performance"}
                </td>
              </tr>
              <tr className="border-t border-ink/20">
                <td className="p-2">
                  {isFr
                    ? "Sécurité et prévention des abus"
                    : "Security and abuse prevention"}
                </td>
                <td className="p-2">
                  {isFr ? "Intérêt légitime" : "Legitimate interest"}
                </td>
              </tr>
              <tr className="border-t border-ink/20">
                <td className="p-2">
                  {isFr
                    ? "Amélioration du service"
                    : "Service improvement"}
                </td>
                <td className="p-2">
                  {isFr ? "Intérêt légitime" : "Legitimate interest"}
                </td>
              </tr>
              <tr className="border-t border-ink/20">
                <td className="p-2">
                  {isFr
                    ? "Communications marketing"
                    : "Marketing communications"}
                </td>
                <td className="p-2">
                  {isFr ? "Consentement" : "Consent"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Conservation */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr
            ? "4. Durée de conservation"
            : "4. Data Retention"}
        </h2>
        <ul className="list-square pl-5 space-y-2">
          <li>
            {isFr
              ? "Données de compte : durée de la relation contractuelle + 3 ans."
              : "Account data: duration of the contractual relationship + 3 years."}
          </li>
          <li>
            {isFr
              ? `Conversations : ${formatMonths(retention.conversationMonths, true)} après la dernière activité.`
              : `Conversations: ${formatMonths(retention.conversationMonths, false)} after last activity.`}
          </li>
          <li>
            {isFr
              ? `Journaux d\u2019usage de l\u2019API (volumes et coûts, sans contenu de message) : ${formatMonths(retention.usageMonths, true)}.`
              : `API usage logs (volumes and costs, no message content): ${formatMonths(retention.usageMonths, false)}.`}
          </li>
          <li>
            {isFr
              ? `Données de facturation : ${formatMonths(retention.billingMonths, true)} (obligation légale).`
              : `Billing data: ${formatMonths(retention.billingMonths, false)} (legal obligation).`}
          </li>
          <li>
            {isFr
              ? `Logs techniques : ${formatMonths(retention.technicalMonths, true)}. Les sessions et jetons expirés sont supprimés dès leur expiration.`
              : `Technical logs: ${formatMonths(retention.technicalMonths, false)}. Expired sessions and tokens are deleted as soon as they expire.`}
          </li>
        </ul>
      </section>

      {/* 5. Droits */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr
            ? "5. Vos droits (RGPD)"
            : "5. Your Rights (GDPR)"}
        </h2>
        <p className="mb-2">
          {isFr
            ? "Conformément au Règlement Général sur la Protection des Données (RGPD), vous disposez des droits suivants :"
            : "In accordance with the General Data Protection Regulation (GDPR), you have the following rights:"}
        </p>
        <ul className="list-square pl-5 space-y-1">
          <li>
            <strong>{isFr ? "Droit d'accès" : "Right of access"}</strong>
            {isFr
              ? " : obtenir la confirmation que vos données sont traitées et en recevoir une copie."
              : ": obtain confirmation that your data is processed and receive a copy."}
          </li>
          <li>
            <strong>{isFr ? "Droit de rectification" : "Right of rectification"}</strong>
            {isFr
              ? " : corriger des données inexactes ou incomplètes."
              : ": correct inaccurate or incomplete data."}
          </li>
          <li>
            <strong>{isFr ? "Droit à l'effacement" : "Right to erasure"}</strong>
            {isFr
              ? " (« droit à l'oubli ») : demander la suppression de vos données."
              : ' ("right to be forgotten"): request deletion of your data.'}
          </li>
          <li>
            <strong>{isFr ? "Droit à la limitation" : "Right to restriction"}</strong>
            {isFr
              ? " : restreindre le traitement dans certains cas."
              : ": restrict processing in certain cases."}
          </li>
          <li>
            <strong>{isFr ? "Droit à la portabilité" : "Right to portability"}</strong>
            {isFr
              ? " : recevoir vos données dans un format structuré et les transmettre à un autre responsable."
              : ": receive your data in a structured format and transmit it to another controller."}
          </li>
          <li>
            <strong>{isFr ? "Droit d'opposition" : "Right to object"}</strong>
            {isFr
              ? " : vous opposer au traitement de vos données pour des raisons légitimes."
              : ": object to the processing of your data for legitimate reasons."}
          </li>
          <li>
            <strong>{isFr ? "Droit de retirer votre consentement" : "Right to withdraw consent"}</strong>
            {isFr
              ? " : à tout moment, sans affecter la licéité du traitement antérieur."
              : ": at any time, without affecting the lawfulness of prior processing."}
          </li>
          <li>
            <strong>{isFr ? "Droit de définir des directives post-mortem" : "Right to define post-mortem directives"}</strong>
            {isFr
              ? " : concernant le sort de vos données après votre décès."
              : ": regarding the fate of your data after your death."}
          </li>
        </ul>
        <p className="mt-4">
          {isFr
            ? "Le droit à l'effacement peut être exercé en libre-service depuis Paramètres → Zone dangereuse (suppression réversible pendant 14 jours). Pour les autres droits, contactez-nous à contact@mattok.ch. Une réponse vous sera apportée dans un délai d'un mois."
            : "The right to erasure can be exercised directly from Settings → Danger zone (reversible for 14 days). For other rights, contact us at contact@mattok.ch. A response will be provided within one month."}
        </p>
      </section>

      {/* 6. Cookies */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr ? "6. Cookies" : "6. Cookies"}
        </h2>
        <p>
          {isFr
            ? "TokRouter utilise uniquement des cookies techniques strictement nécessaires au fonctionnement du service : cookie de session (authentification) et cookie de préférence de langue. Aucun cookie publicitaire ou de tracking n'est déposé. Conformément à la directive ePrivacy, ces cookies ne requièrent pas de consentement préalable."
            : "TokRouter uses only strictly necessary technical cookies for service operation: session cookie (authentication) and language preference cookie. No advertising or tracking cookies are placed. In accordance with the ePrivacy Directive, these cookies do not require prior consent."}
        </p>
      </section>

      {/* 7. Sous-traitants */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr ? "7. Sous-traitants" : "7. Third-Party Processors"}
        </h2>
        <ul className="list-square pl-5 space-y-2">
          <li>
            <strong>Stripe, Inc.</strong>
            {" — "}
            {isFr
              ? "traitement des paiements (certifié PCI DSS Level 1)."
              : "payment processing (PCI DSS Level 1 certified)."}
          </li>
          <li>
            <strong>OpenRouter</strong>
            {" — "}
            {isFr
              ? "transmission des requêtes aux modèles d'IA pour traitement."
              : "transmission of requests to AI models for processing."}
          </li>
          <li>
            <strong>{isFr ? "Hébergeur" : "Hosting provider"}</strong>
            {" — "}
            {isFr
              ? "infrastructure d'hébergement située dans l'Union européenne."
              : "hosting infrastructure located within the European Union."}
          </li>
        </ul>
        <p className="mt-2">
          {isFr
            ? "Des clauses contractuelles types (CCT) de la Commission européenne encadrent les transferts de données hors UE, le cas échéant."
            : "European Commission Standard Contractual Clauses (SCCs) govern any data transfers outside the EU."}
        </p>
      </section>

      {/* 8. Sécurité */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr ? "8. Sécurité" : "8. Security"}
        </h2>
        <p>
          {isFr
            ? "TokRouter met en œuvre des mesures techniques et organisationnelles appropriées pour protéger vos données : chiffrement TLS en transit, hachage des mots de passe (bcrypt), accès restreint aux données, surveillance continue. En cas de violation de données à risque, nous vous notifierons ainsi qu'à la CNIL dans les 72 heures."
            : "TokRouter implements appropriate technical and organizational measures to protect your data: TLS encryption in transit, password hashing (bcrypt), restricted data access, continuous monitoring. In case of a high-risk data breach, we will notify you and the relevant supervisory authority within 72 hours."}
        </p>
      </section>

      {/* 9. CNIL */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold border-b border-ink pb-1 mb-4">
          {isFr
            ? "9. Droit de plainte (CNIL)"
            : "9. Right to Complain"}
        </h2>
        <p>
          {isFr
            ? "Si vous estimez que le traitement de vos données n'est pas conforme à la réglementation, vous pouvez introduire une réclamation auprès de la Commission Nationale de l'Informatique et des Libertés (CNIL) : www.cnil.fr — 3 Place de Fontenoy, 75007 Paris."
            : "If you believe your data processing does not comply with regulations, you may lodge a complaint with your local data protection supervisory authority. In France: CNIL — www.cnil.fr."}
        </p>
      </section>

      <div className="nb-card bg-yellow p-4 mt-10">
        <p className="text-sm font-medium">
          {isFr
            ? "PinStudio / TokRouter — Contact : contact@mattok.ch — Route de la Crête Blanche 28A Granges 3977, Suisse"
            : "PinStudio / TokRouter — Contact: contact@mattok.ch — Route de la Crête Blanche 28A Granges 3977, Switzerland"}
        </p>
      </div>
    </div>
  );
}

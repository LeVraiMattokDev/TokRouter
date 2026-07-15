/**
 * Registre centralisé des sous-traitants (fournisseurs de données) affichés
 * sur /providers. `"TO_CONFIRM"` marque une information non vérifiable dans
 * le code ou la configuration : elle ne doit jamais s'afficher comme un fait
 * certain en production (voir `isFieldConfirmed` / la page /providers).
 */

export const TO_CONFIRM = "TO_CONFIRM" as const;
export type Confirmable = string | typeof TO_CONFIRM;

export type Subprocessor = {
  id: string;
  name: string;
  category: "payment" | "ai-inference" | "hosting" | "email";
  role: { fr: string; en: string };
  dataShared: { fr: string; en: string };
  region: Confirmable;
  retentionPolicy: Confirmable;
  policyUrl?: string;
};

export function isConfirmed(value: Confirmable): value is string {
  return value !== TO_CONFIRM;
}

export const SUBPROCESSORS: Subprocessor[] = [
  {
    id: "stripe",
    name: "Stripe, Inc.",
    category: "payment",
    role: {
      fr: "Traitement des paiements et des abonnements",
      en: "Payment and subscription processing",
    },
    dataShared: {
      fr: "Nom, email et informations de paiement — traitées directement par Stripe, jamais stockées par TokRouter.",
      en: "Name, email, and payment details — handled directly by Stripe, never stored by TokRouter.",
    },
    region: "États-Unis, certifié PCI-DSS niveau 1 ; clauses contractuelles types pour les transferts hors UE",
    retentionPolicy: TO_CONFIRM,
    policyUrl: "https://stripe.com/privacy",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    category: "ai-inference",
    role: {
      fr: "Routage des requêtes vers les fournisseurs de modèles d'IA (OpenAI, Anthropic, Google, Meta…)",
      en: "Routing requests to AI model providers (OpenAI, Anthropic, Google, Meta…)",
    },
    dataShared: {
      fr: "Le contenu de la requête envoyée au modèle choisi (messages, fichiers joints convertis en texte).",
      en: "The content of the request sent to the chosen model (messages, attached files converted to text).",
    },
    region: TO_CONFIRM,
    retentionPolicy: TO_CONFIRM,
    policyUrl: "https://openrouter.ai/privacy",
  },
  {
    id: "hosting",
    name: TO_CONFIRM,
    category: "hosting",
    role: {
      fr: "Hébergement de l'application et de la base de données",
      en: "Application and database hosting",
    },
    dataShared: {
      fr: "L'ensemble des données de la plateforme (comptes, conversations, journaux d'usage).",
      en: "All platform data (accounts, conversations, usage logs).",
    },
    region: "Union européenne",
    retentionPolicy: TO_CONFIRM,
  },
  {
    id: "smtp",
    name: "Fournisseur SMTP (configuré par l'administrateur)",
    category: "email",
    role: {
      fr: "Envoi des emails transactionnels (réinitialisation de mot de passe)",
      en: "Sending transactional emails (password reset)",
    },
    dataShared: {
      fr: "Adresse email et contenu du message envoyé.",
      en: "Email address and the content of the message sent.",
    },
    region: TO_CONFIRM,
    retentionPolicy: TO_CONFIRM,
  },
];

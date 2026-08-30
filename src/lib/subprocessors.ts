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
    id: "openrouter",
    name: "OpenRouter",
    category: "ai-inference",
    role: {
      fr: "Routage des requêtes vers les modèles d’IA activés",
      en: "Routing requests to enabled AI models",
    },
    dataShared: {
      fr: "Contenu des requêtes, instructions, pièces jointes prises en charge et paramètres nécessaires à l’inférence.",
      en: "Request content, instructions, supported attachments, and parameters required for inference.",
    },
    region: TO_CONFIRM,
    retentionPolicy: TO_CONFIRM,
    policyUrl: "https://openrouter.ai/privacy",
  },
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
];

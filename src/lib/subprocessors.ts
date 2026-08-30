/**
 * Registre des sous-traitants affiché sur /providers.
 *
 * Le registre vit en base et se gère depuis Admin → Sous-traitants. Il était
 * auparavant une constante TypeScript avec des marqueurs `TO_CONFIRM` :
 * renseigner le nom de l'hébergeur ou une durée de conservation demandait un
 * commit et un redéploiement, alors que c'est une information contractuelle
 * qui change indépendamment du code.
 *
 * Un champ laissé vide reste non confirmé : la page publique affiche « non
 * communiqué » plutôt qu'une affirmation que rien ne soutient.
 *
 * Ce module ne contient que des types et des constantes : les composants
 * client de l'administration l'importent, et l'accès base vit dans
 * `subprocessors-store.ts`.
 */

export const SUBPROCESSOR_CATEGORIES = [
  "payment",
  "ai-inference",
  "hosting",
  "email",
] as const;
export type SubprocessorCategory = (typeof SUBPROCESSOR_CATEGORIES)[number];

export function isSubprocessorCategory(value: string): value is SubprocessorCategory {
  return (SUBPROCESSOR_CATEGORIES as readonly string[]).includes(value);
}

export type Subprocessor = {
  id: string;
  name: string;
  category: SubprocessorCategory;
  roleFr: string;
  roleEn: string;
  dataSharedFr: string;
  dataSharedEn: string;
  /** Chaîne vide = information non confirmée. */
  region: string;
  /** Chaîne vide = information non confirmée. */
  retentionPolicy: string;
  policyUrl: string | null;
  sortOrder: number;
};

/** Un champ est confirmé dès qu'il porte une valeur non vide. */
export function isConfirmed(value: string): boolean {
  return value.trim().length > 0;
}

/** Données d'amorçage d'une base neuve. Voir `scripts/seed-content.ts`. */
export const INITIAL_SUBPROCESSORS: Omit<Subprocessor, "id">[] = [
  {
    name: "OpenRouter",
    category: "ai-inference",
    roleFr: "Routage des requêtes vers les modèles d’IA activés",
    roleEn: "Routing requests to enabled AI models",
    dataSharedFr:
      "Contenu des requêtes, instructions, pièces jointes prises en charge et paramètres nécessaires à l’inférence.",
    dataSharedEn:
      "Request content, instructions, supported attachments, and parameters required for inference.",
    region: "",
    retentionPolicy: "",
    policyUrl: "https://openrouter.ai/privacy",
    sortOrder: 0,
  },
  {
    name: "Stripe, Inc.",
    category: "payment",
    roleFr: "Traitement des paiements et des abonnements",
    roleEn: "Payment and subscription processing",
    dataSharedFr:
      "Nom, email et informations de paiement — traitées directement par Stripe, jamais stockées par TokRouter.",
    dataSharedEn:
      "Name, email, and payment details — handled directly by Stripe, never stored by TokRouter.",
    region:
      "États-Unis, certifié PCI-DSS niveau 1 ; clauses contractuelles types pour les transferts hors UE",
    retentionPolicy: "",
    policyUrl: "https://stripe.com/privacy",
    sortOrder: 1,
  },
];

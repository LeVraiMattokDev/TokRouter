/**
 * Changelog public, tenu à la main (voir /changelog). Un historique Git
 * généré automatiquement serait peu lisible pour un visiteur ; ajoutez une
 * entrée ici à chaque changement notable plutôt que de régénérer la liste.
 */

export type ChangelogEntryType = "feature" | "fix" | "breaking";

export type ChangelogEntry = {
  date: string; // YYYY-MM-DD
  type: ChangelogEntryType;
  title: { fr: string; en: string };
  description: { fr: string; en: string };
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2026-08-28",
    type: "feature",
    title: {
      fr: "Fichiers générés par le modèle (PDF, CSV…)",
      en: "Model-generated files (PDF, CSV…)",
    },
    description: {
      fr: "Demandez un PDF, un CSV ou un JSON dans le chat : le document apparaît comme un téléchargement, mis en page automatiquement.",
      en: "Ask for a PDF, CSV or JSON in the chat: the document shows up as a download, laid out automatically.",
    },
  },
  {
    date: "2026-08-28",
    type: "feature",
    title: { fr: "Génération d'images dans le chat", en: "Image generation in chat" },
    description: {
      fr: "Les modèles capables de produire des images les affichent directement dans la conversation ; les images envoyées restent visibles par le modèle aux tours suivants.",
      en: "Models that can produce images now show them right in the conversation, and uploaded images stay visible to the model on later turns.",
    },
  },
  {
    date: "2026-08-28",
    type: "feature",
    title: { fr: "Changement de mot de passe", en: "Password change" },
    description: {
      fr: "Paramètres → Mot de passe permet de changer son mot de passe sans passer par l'e-mail de réinitialisation ; les autres sessions sont déconnectées.",
      en: "Settings → Password lets you change your password without the reset email; your other sessions are signed out.",
    },
  },
  {
    date: "2026-07-15",
    type: "feature",
    title: { fr: "Page de tarifs publique", en: "Public pricing page" },
    description: {
      fr: "/pricing est consultable sans connexion, avec un exemple réel de calcul de coût par modèle.",
      en: "/pricing is viewable without an account, with a real per-model cost calculation example.",
    },
  },
  {
    date: "2026-07-15",
    type: "feature",
    title: { fr: "Documentation traduite en anglais", en: "Documentation translated to English" },
    description: {
      fr: "Les 8 guides existent désormais en français et en anglais, avec un bandeau explicite si une traduction manque encore.",
      en: "All 8 guides now exist in French and English, with an explicit banner when a translation is still missing.",
    },
  },
  {
    date: "2026-07-15",
    type: "feature",
    title: { fr: "Suppression de compte en libre-service", en: "Self-service account deletion" },
    description: {
      fr: "Paramètres → Zone dangereuse permet de supprimer son compte sans passer par le support.",
      en: "Settings → Danger zone lets you delete your account without contacting support.",
    },
  },
  {
    date: "2026-07-15",
    type: "feature",
    title: { fr: "Pages fournisseurs, statut et à propos", en: "Providers, status, and about pages" },
    description: {
      fr: "/providers liste les sous-traitants, /status affiche l'état réel des services, /about présente le projet.",
      en: "/providers lists subprocessors, /status shows the real state of services, /about introduces the project.",
    },
  },
  {
    date: "2026-07-15",
    type: "fix",
    title: { fr: "Affirmations de confidentialité corrigées", en: "Privacy claims corrected" },
    description: {
      fr: "Retrait de « anonymisé à 100% » sur la page d'accueil, remplacé par une explication vérifiable de ce qui est conservé et transmis.",
      en: "Removed the \"100% anonymized\" claim on the homepage, replaced with a verifiable explanation of what is stored and shared.",
    },
  },
  {
    date: "2026-07-15",
    type: "fix",
    title: { fr: "Cohérence des montants de recharge", en: "Top-up amount consistency" },
    description: {
      fr: "Le montant minimum affiché dans le formulaire correspond désormais à celui vérifié côté serveur (10 € – 500 €).",
      en: "The minimum amount shown in the form now matches the one enforced server-side (€10–€500).",
    },
  },
];

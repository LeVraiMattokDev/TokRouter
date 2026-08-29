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
    date: "2026-08-29",
    type: "feature",
    title: { fr: "Images, fichiers et preview de code", en: "Images, files, and code previews" },
    description: {
      fr: "Le chat accepte les principaux formats bureautiques, les archives, les images et le code. Il peut créer des images, prévisualiser du code et exporter une réponse en PDF, DOCX, Markdown, texte ou HTML.",
      en: "Chat now accepts common office formats, archives, images, and code. It can create images, preview code, and export an answer as PDF, DOCX, Markdown, text, or HTML.",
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

/**
 * Changelog public (/changelog).
 *
 * Le contenu vit en base et se gère depuis Admin → Changelog. Il était
 * auparavant une constante TypeScript : annoncer une nouveauté demandait un
 * commit et un redéploiement, ce qui garantissait que le changelog serait
 * toujours en retard sur le produit.
 *
 * `INITIAL_CHANGELOG` ne sert plus qu'à amorcer une base vide
 * (`npm run db:seed-content`) ; elle n'est jamais lue par les pages.
 *
 * Ce module ne contient que des types et des constantes : les composants
 * client de l'administration l'importent, et l'accès base vit dans
 * `changelog-store.ts`.
 */

export const CHANGELOG_TYPES = ["feature", "fix", "breaking"] as const;
export type ChangelogEntryType = (typeof CHANGELOG_TYPES)[number];

export function isChangelogType(value: string): value is ChangelogEntryType {
  return (CHANGELOG_TYPES as readonly string[]).includes(value);
}

export type ChangelogEntry = {
  id: string;
  entryDate: string;
  type: ChangelogEntryType;
  titleFr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  published: boolean;
};

/** Données d'amorçage d'une base neuve. Voir `scripts/seed-content.ts`. */
export const INITIAL_CHANGELOG: Omit<ChangelogEntry, "id" | "published">[] = [
  {
    entryDate: "2026-08-29",
    type: "feature",
    titleFr: "Images, fichiers et preview de code",
    titleEn: "Images, files, and code previews",
    descriptionFr:
      "Le chat accepte les principaux formats bureautiques, les archives, les images et le code. Il peut créer des images, prévisualiser du code et exporter une réponse en PDF, DOCX, Markdown, texte ou HTML.",
    descriptionEn:
      "Chat now accepts common office formats, archives, images, and code. It can create images, preview code, and export an answer as PDF, DOCX, Markdown, text, or HTML.",
  },
  {
    entryDate: "2026-07-15",
    type: "feature",
    titleFr: "Page de tarifs publique",
    titleEn: "Public pricing page",
    descriptionFr:
      "/pricing est consultable sans connexion, avec un exemple réel de calcul de coût par modèle.",
    descriptionEn:
      "/pricing is viewable without an account, with a real per-model cost calculation example.",
  },
  {
    entryDate: "2026-07-15",
    type: "feature",
    titleFr: "Documentation traduite en anglais",
    titleEn: "Documentation translated to English",
    descriptionFr:
      "Les 8 guides existent désormais en français et en anglais, avec un bandeau explicite si une traduction manque encore.",
    descriptionEn:
      "All 8 guides now exist in French and English, with an explicit banner when a translation is still missing.",
  },
  {
    entryDate: "2026-07-15",
    type: "feature",
    titleFr: "Suppression de compte en libre-service",
    titleEn: "Self-service account deletion",
    descriptionFr:
      "Paramètres → Zone dangereuse permet de supprimer son compte sans passer par le support.",
    descriptionEn:
      "Settings → Danger zone lets you delete your account without contacting support.",
  },
];

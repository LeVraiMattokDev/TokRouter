# Fournisseurs et sous-traitants

La page publique `/providers` est générée depuis `src/lib/subprocessors.ts`
— c'est la seule source à modifier, jamais le composant de la page.

## Ajouter ou corriger une entrée

Éditez le tableau `SUBPROCESSORS` dans `src/lib/subprocessors.ts`. Chaque
champ qui n'est pas vérifiable dans le code doit rester `TO_CONFIRM` plutôt
que d'être deviné :

- En développement, `/providers` affiche ces champs comme
  « À confirmer (visible uniquement en développement) ».
- En production, ils s'affichent comme « Non communiqué publiquement pour
  le moment » — jamais comme un fait certain inventé.

## Entrées actuellement publiées

Stripe et OpenRouter sont listés sur `/providers`, car leur usage est confirmé
par la configuration et le code du projet. Les champs de région ou de
conservation qui ne sont pas confirmés restent marqués `TO_CONFIRM`.
L’hébergeur et le fournisseur SMTP ne sont pas nommés tant que leur identité
ne peut pas être vérifiée dans la configuration du dépôt.

## Pourquoi une entrée par catégorie plutôt qu'un texte libre

Le typage (`category: "payment" | "ai-inference" | "hosting" | "email"`)
sert à garder `/providers` cohérent avec le reste du site (mêmes couleurs
que le reste de l'admin : jaune = facturation, bleu = IA, vert = infra, rose
= API/erreurs) et à faciliter l'ajout d'une nouvelle catégorie si un nouveau
type de sous-traitant apparaît (ex: un service d'observabilité).

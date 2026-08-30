# Architecture

Ce document décrit le fonctionnement réel du projet tel qu'implémenté — pas
une architecture cible. Voir aussi `PRICING_AND_CREDITS.md`, `SECURITY.md`,
`PROVIDERS.md` et `DEPLOYMENT.md`.

## Stack

- **Next.js 16** (App Router, React 19, TypeScript strict, Turbopack), Tailwind 4.
- **PostgreSQL + Drizzle ORM** (`src/db/schema.ts`). Pas de migrations
  versionnées : le schéma est appliqué avec `drizzle-kit push`
  (`npm run db:push`), qui diffuse le schéma directement sans historique de
  migration fichier par fichier.
- **Better Auth** (email/mot de passe) — `src/lib/auth.ts`. Le rôle `admin`
  est attribué automatiquement à l'inscription si l'email correspond à
  `ADMIN_EMAIL`.
- **Stripe** — abonnements obligatoires + recharge de crédits à la carte
  (réservée aux abonnés). Webhooks idempotents via un `ref` unique sur
  `credit_transactions`.
- **OpenRouter** — unique fournisseur de modèles en amont. `src/lib/openrouter.ts`
  proxifie `/api/v1/chat/completions` (format OpenAI). `src/lib/anthropic-compat.ts`
  traduit ce même flux vers/depuis le format Anthropic Messages pour
  `/api/v1/messages`.
- **next-intl** (FR par défaut, EN sur `/en`) — `src/i18n/`, `src/proxy.ts`
  (renommage Next 16 de `middleware.ts`).
- **ESLint 9 + eslint-config-next** (flat config, `eslint.config.mjs`) et
  **Vitest** (`vitest.config.ts`) pour les tests unitaires purs (pas de DB de
  test disponible dans cet environnement — voir la section Tests).

## Flux de facturation (vue d'ensemble)

1. Un appel arrive sur `/api/v1/chat/completions` (OpenAI) ou `/api/v1/messages`
   (Anthropic), authentifié par une clé API (`sk-tok-…` / `sk-ant-tok-…`,
   hachée en SHA-256, jamais stockée en clair).
2. `checkModelAndBalance` vérifie que le modèle est activé et que
   l'utilisateur est payant (abonné actif OU solde de crédits positif) ou que
   le modèle est en accès gratuit.
3. La requête est transférée telle quelle à OpenRouter avec
   `usage: { include: true }` pour récupérer le coût exact facturé.
4. `recordUsageAndDebit` calcule les crédits (`calculateCredits`, marge
   globale ou tarifs custom par modèle) et débite le solde — **après** une
   réponse réussie uniquement, jamais en cas d'erreur fournisseur.
5. Le ledger `credit_transactions` trace chaque mouvement (grant/usage/
   adjustment), avec un `ref` unique pour l'idempotence (webhooks Stripe,
   codes de réclamation).

Voir `PRICING_AND_CREDITS.md` pour le détail chiffré.

## Modules centraux (à ne pas dupliquer)

- `src/lib/pricing.ts` — point d'accès unique aux plans actifs et à la
  configuration de tarification (marge, recharge, limites). Utilisé par la
  landing page, `/pricing` et `/subscribe`.
- `src/lib/settings.ts` — paramètres globaux clé/valeur (table `settings`),
  avec valeurs par défaut si absents.
- `src/lib/subprocessors.ts` / `src/lib/changelog.ts` — types, constantes et
  données d'amorçage seulement. Le contenu réel vit en base et se gère depuis
  Admin → Sous-traitants et Admin → Changelog ; les lectures sont dans
  `*-store.ts`. Cette séparation n'est pas cosmétique : ces constantes sont
  importées par des composants client, et un module qui porterait aussi
  l'accès `db` embarquerait le pilote `postgres` dans le bundle du navigateur.
- `src/lib/maintenance.ts` — anonymisation des comptes supprimés, purge selon
  les durées de conservation, synchronisation du catalogue. Déclenché par
  `/api/cron/maintenance` ou depuis Admin → Maintenance.
- `src/lib/env.ts` — validation de la configuration de production, appelée par
  `src/instrumentation.ts` avant le premier traitement de requête.
- `src/lib/site.ts` — URL de production utilisée dans le contenu statique
  public (exemples de code, sitemap).
- `src/lib/dates.ts` — petits helpers de date (`daysAgo`, `daysFromNow`) pour
  rester compatible avec la règle ESLint `react-hooks/purity`, qui interdit
  d'appeler `Date.now()`/`new Date()` directement dans un composant serveur.

## Internationalisation (docs)

Chaque page de documentation publique (`docs/*.md`) est un fichier
indépendant avec un slug propre et un champ `locale` en frontmatter. Une
traduction EN/FR partage le même `order` mais a un slug différent (ex:
`demarrer.md` vs `getting-started.md`). `/docs` n'affiche jamais un mélange
FR/EN : si aucune page n'existe dans la langue demandée, la liste retombe
entièrement sur le français avec un bandeau explicite (voir
`src/app/[locale]/docs/page.tsx`).

## Tests

`npm run test` exécute les tests unitaires purs (Vitest) : traduction
Anthropic↔OpenAI, calcul des tarifs affichés, génération/normalisation des
codes de réclamation, hachage des clés API, détection des erreurs Stripe,
cohérence des clés i18n FR/EN, cohérence des sources de prix entre les
pages. Ces tests n'ont pas besoin de base de données.

Les tests qui nécessiteraient une vraie base de données (ledger de crédits,
webhooks Stripe, rate limiting, flux de checkout complet) n'ont pas été
ajoutés dans cette session : la seule base disponible est celle du
développeur (`docker-compose.yml`, port 5432), et y écrire des données de
test au fil de l'exécution des tests risquerait de polluer un environnement
de travail réel. Une vraie suite d'intégration nécessiterait une base
Postgres jetable dédiée aux tests (conteneur éphémère par run).

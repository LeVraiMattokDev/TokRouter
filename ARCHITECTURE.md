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

## Fichiers dans le chat (entrée et sortie)

Trois mécanismes distincts, volontairement séparés :

1. **Pièces jointes de l'utilisateur** — `src/lib/attachments.ts` convertit
   chaque fichier en texte (PDF via `pdf-parse`, fichiers texte tels quels) et,
   pour une image ou un PDF scanné, en parties `image_url` envoyées au modèle.
   Une image est conservée en base (`message_attachments.data_url`, plafonnée)
   pour être réinjectée aux tours suivants : sans cela une conversation vision
   « oubliait » l'image dès le message d'après. Les images d'historique sont
   plafonnées (`MAX_HISTORY_IMAGES`) pour ne pas gonfler chaque requête.
2. **Images produites par le modèle** — `forwardChatCompletion` demande
   `modalities: ["image", "text"]` aux seuls modèles qui déclarent une sortie
   image (`models.supports_image_output`, synchronisé depuis OpenRouter), lit
   les images du flux (`delta.images`) et les remonte à `onFinish`. Le chat les
   stocke dans `generated_images` (base, pas disque : cluster PM2 sans volume
   partagé) et les ressert via `/api/files/images/<id>`, avec vérification du
   propriétaire de la conversation. Les images du tour précédent sont
   renvoyées avec le message suivant (jointes à la demande de l'utilisateur,
   le format OpenAI n'acceptant pas d'image dans un message assistant) pour
   permettre une retouche — limité au message précédent immédiat, car chaque
   image renvoyée est facturée.
3. **Documents produits par le modèle** — `src/lib/generated-files.ts` (module
   isomorphe : le navigateur l'utilise pendant le streaming) définit la
   convention ` ```tokfile:nom.ext `, le prompt système qui l'enseigne au
   modèle, et la liste blanche d'extensions. Rien n'est stocké : le fichier est
   rendu à la demande par `POST /api/files/render`
   (`src/lib/file-render.ts` + `src/lib/pdf.ts`), donc toujours identique au
   message affiché. `src/lib/pdf.ts` est un générateur de PDF 1.4 écrit à la
   main (polices standard, largeurs de glyphes réelles, pagination,
   encodage WinAnsi) : produire un PDF n'ajoute aucune dépendance.

## Modules centraux (à ne pas dupliquer)

- `src/lib/pricing.ts` — point d'accès unique aux plans actifs et à la
  configuration de tarification (marge, recharge, limites). Utilisé par la
  landing page, `/pricing` et `/subscribe`.
- `src/lib/settings.ts` — paramètres globaux clé/valeur (table `settings`),
  avec valeurs par défaut si absents.
- `src/lib/subprocessors.ts` — registre des sous-traitants affiché sur
  `/providers`.
- `src/lib/changelog.ts` — entrées du changelog public (`/changelog`), tenues
  à la main.
- `src/lib/site.ts` — URL de production utilisée dans le contenu statique
  public (exemples de code, sitemap).
- `src/lib/generated-files.ts` — convention `tokfile` (parsing + prompt
  système) partagée par le serveur et le chat. Toute évolution du format doit
  rester cohérente avec `FILE_OUTPUT_SYSTEM_PROMPT`, ce que vérifie un test.
- `src/lib/pdf.ts` — seul générateur de PDF du projet.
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
pages, extraction des pièces jointes (PDF avec et sans couche de texte,
images), découpage des blocs `tokfile` et génération de PDF (relu par
`pdf-parse`, ce qui vérifie que le fichier produit est réellement valide).
Ces tests n'ont pas besoin de base de données.

Les tests qui nécessiteraient une vraie base de données (ledger de crédits,
webhooks Stripe, rate limiting, flux de checkout complet) n'ont pas été
ajoutés dans cette session : la seule base disponible est celle du
développeur (`docker-compose.yml`, port 5432), et y écrire des données de
test au fil de l'exécution des tests risquerait de polluer un environnement
de travail réel. Une vraie suite d'intégration nécessiterait une base
Postgres jetable dédiée aux tests (conteneur éphémère par run).

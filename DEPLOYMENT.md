# Déploiement

## Installation locale

```bash
docker compose up -d          # PostgreSQL (docker-compose.yml)
cp .env.example .env          # puis renseigner les valeurs (voir commentaires)
npm install
npm run db:push                # applique le schéma Drizzle (pas de fichiers de migration)
npm run dev
```

## Vérifications avant tout déploiement

```bash
npm run lint       # ESLint (eslint-config-next, flat config)
npx tsc --noEmit    # TypeScript strict, sans émission
npm run test        # Vitest — tests unitaires purs, sans base de données
npm run build       # Build de production Next.js (Turbopack)
```

Aucune de ces commandes ne doit être ignorée avant un déploiement. Le build
échoue si TypeScript échoue ; le lint et les tests n'y sont pas intégrés par
défaut (à ajouter dans le pipeline CI si vous en configurez un).

## Variables d'environnement obligatoires en production

Voir `.env.example` pour la liste complète et les commentaires. En
particulier :

- `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, `NODE_ENV=production`
- `ADMIN_EMAIL` — l'inscription avec cet email donne le rôle admin
- `OPENROUTER_API_KEY`
- `DEV_MODE=false` + `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` (clés
  **live**, pas test)
- `SMTP_*` — sans ça, le reset de mot de passe ne peut pas envoyer d'email
  (voir `SECURITY.md` pour la vulnérabilité `nodemailer` à traiter avant mise
  en production si ce n'est pas déjà fait)
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- `PROVIDER_KEY_ENCRYPTION_SECRET` — requis uniquement si vous ajoutez un
  fournisseur personnalisé depuis Admin → Fournisseurs (chiffre les clés API
  de ces fournisseurs en base). La générer avant le premier fournisseur créé
  et ne plus la changer ensuite : elle casserait le déchiffrement des clés
  déjà stockées.
- `PINLLM_ENTITLEMENT_SUBJECT_SECRET` : secret HMAC distinct, utilisé pour
  dériver les identifiants opaques renvoyés à PinLLM.
- `PINLLM_ENTITLEMENT_KEYS_JSON` : tableau JSON de clés privées Ed25519
  `{keyId, privateKey}` encodées en PEM ou PEM base64url. Une clé de secours
  peut rester dans le tableau pendant sa période de rotation.
- `PINLLM_ENTITLEMENT_ACTIVE_KEY_ID` : identifiant de la clé qui signe les
  nouveaux droits. Pour une configuration à une seule clé, utilisez à la
  place `PINLLM_ENTITLEMENT_PRIVATE_KEY` et `PINLLM_ENTITLEMENT_KEY_ID`.

## Processus (PM2)

`ecosystem.config.js` lance l'application en mode cluster (tous les cœurs
CPU, zero-downtime reload) :

```bash
npm run build
pm2 start ecosystem.config.js
pm2 reload tokrouter   # déploiement sans coupure
```

Le rate limiting et les compteurs associés sont stockés en base
(`rate_limit_counters`) précisément pour rester corrects en cluster
multi-process — ne pas passer en mode single-instance sans en tenir compte
si vous changez cette architecture.

## Webhooks Stripe

```bash
# développement
stripe listen --forward-to localhost:3000/api/stripe/webhook
# copier le whsec_... affiché dans STRIPE_WEBHOOK_SECRET
```

En production : configurer un endpoint sur
`https://tokrouter.mattok.ch/api/stripe/webhook` avec les événements
`customer.subscription.*` et `invoice.paid`, et `checkout.session.completed`
(recharges de crédits).

## Base de données

`npm run db:push` (drizzle-kit push) diffuse le schéma directement — il n'y
a pas d'historique de migration versionné dans ce projet. Si vous ajoutez
un champ nullable ou une nouvelle table, `db:push` suffit et est
rétrocompatible. Pour un changement plus risqué (colonne NOT NULL sur une
table existante, renommage), générez d'abord une migration explicite
(`npm run db:generate`) et relisez le SQL généré avant de l'appliquer —
`db:push` seul ne vous montre pas le SQL avant de l'exécuter.

**Ne jamais** exécuter `db:push` directement contre la base de production
sans une sauvegarde récente.

## Contrat PinLLM

Avant d'activer l'intégration PinLLM, appliquez
`migrations/20260829_pinllm_entitlements.sql` ou contrôlez son équivalent via
`npm run db:push`. Configurez ensuite au moins une clé Ed25519 et créez un
mapping explicite dans **Admin → PinLLM**. Un plan TokRouter sans mapping ne
donne aucun droit PinLLM.

## Mises à jour PinLLM

Appliquez `migrations/20260830_pinllm_releases.sql` (ou `npm run db:push`).
Les installeurs uploadés depuis **Admin → PinLLM · Updates** sont écrits sur
disque local sous `PINLLM_RELEASES_DIR` (par défaut `./.data/pinllm-releases`
relatif au cwd du process). Ce dossier n'est pas dans `public/` — il doit
survivre aux déploiements (ne pas le vider lors d'un `git checkout`/rebuild) et
avoir assez d'espace disque pour l'historique des versions. Voir
`docs/pinllm-updates.md`.

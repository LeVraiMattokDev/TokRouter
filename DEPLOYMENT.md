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

## Après une mise à jour du schéma

Les fonctionnalités « images générées » et « images d'historique » ajoutent une
table (`generated_images`) et deux colonnes (`models.supports_image_output`,
`message_attachments.data_url`). Comme il n'y a pas de fichiers de migration,
un déploiement doit exécuter :

```bash
npm run db:push        # applique le schéma Drizzle
```

Puis, dans **Admin → Modèles**, relancer « Synchroniser depuis OpenRouter »
pour renseigner `supports_image_output` sur le catalogue existant (la colonne
vaut `false` par défaut : sans resynchronisation, aucun modèle ne se verra
demander d'images).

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

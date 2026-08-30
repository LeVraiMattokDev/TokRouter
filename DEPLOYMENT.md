# Déploiement

## Installation locale

```bash
docker compose up -d          # PostgreSQL (docker-compose.yml)
cp .env.example .env          # puis renseigner les valeurs (voir commentaires)
npm install
npm run db:push                # applique le schéma Drizzle (pas de fichiers de migration)
npm run db:seed-content        # amorce /changelog et /providers sur une base neuve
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
- `CRON_SECRET` — secret partagé avec le planificateur qui appelle
  `/api/cron/maintenance` (voir « Travaux planifiés » plus bas). Sans lui, la
  route refuse tous les appels : aucun compte supprimé n'est anonymisé et
  aucune donnée n'est purgée.

### Validation au démarrage

`src/instrumentation.ts` appelle `assertProductionEnv()` avant le premier
traitement de requête, avec deux niveaux :

**Bloquant** — uniquement ce sans quoi aucune page ne peut être servie :
`DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`
(manquant, plus court que 32 caractères ou resté à sa valeur d'exemple), et
les URL publiques qui ne seraient pas en `https://` — un cookie de session
`Secure` n'est pas renvoyé sur une origine `http://`, donc personne ne peut
rester connecté.

**Avertissement** — tout le reste : Stripe, `OPENROUTER_API_KEY`,
`ADMIN_EMAIL`, SMTP, `CRON_SECRET`, `PROVIDER_KEY_ENCRYPTION_SECRET`, secrets
PinLLM, `DEV_MODE` resté à `true`. Ces variables dégradent une fonctionnalité
sans empêcher le site de fonctionner ; elles sont journalisées, jamais
bloquantes.

Cette frontière a été apprise en production : une première version rangeait
`PINLLM_ENTITLEMENT_SUBJECT_SECRET` — une intégration entièrement optionnelle,
utilisée seulement par `/api/v1/pinllm/*` — parmi les variables obligatoires.
Le processus s'est arrêté, PM2 l'a relancé en boucle, et le site entier est
tombé alors que seules trois routes étaient concernées. **Une fonctionnalité
manquante ne doit jamais devenir une panne totale** : n'ajoutez une variable à
la liste bloquante que si son absence rend réellement toute page impossible à
servir.

Rien de tout cela ne s'applique hors production : le développement reste
démarrable avec un `.env` minimal.

## Procédure de déploiement

**Le schéma se met à jour avant le code, pas après.** L'ordre n'est pas une
préférence de style : le code déployé lit des colonnes que la base doit déjà
porter (voir « Base de données » plus bas pour ce qui arrive sinon).

```bash
git pull
npm ci                                   # jamais `npm install` — voir plus bas
psql "$DATABASE_URL" -f migrations/<fichier>.sql   # ou `npm run db:push`
npm run build
pm2 reload tokrouter
curl -fsS https://tokrouter.mattok.ch/api/health   # doit renvoyer status: ok
```

Le `curl` final n'est pas décoratif : `/api/health` vérifie la connexion **et**
les objets de schéma que le code lit. Un `503` avec
`"database": "schema-outdated"` nomme les objets manquants et le fichier SQL à
appliquer. Tant qu'il ne renvoie pas `status: ok`, le déploiement n'est pas
terminé, même si le process est `online` sous PM2.

## Processus (PM2)

`ecosystem.config.js` lance l'application en mode cluster (tous les cœurs
CPU, zero-downtime reload) :

```bash
npm ci
npm run build
pm2 start ecosystem.config.js
pm2 reload tokrouter   # déploiement sans coupure
```

`restart_delay`, `max_restarts` et `min_uptime` sont réglés pour qu'une erreur
au démarrage ne parte pas en boucle serrée : après 10 échecs rapprochés, PM2
passe l'application en `errored` et s'arrête. La trace reste lisible en tête
de log au lieu d'être noyée sous des centaines de répétitions, et `pm2 list`
montre l'état réel plutôt qu'un « online » trompeur.

### Installation des dépendances

`@tailwindcss/postcss` et `tailwindcss` sont volontairement déclarés dans
`dependencies`, pas dans `devDependencies`.

La convention veut qu'un outil de build soit une `devDependency` — elle
suppose qu'on construit en CI et qu'on déploie l'artefact. Ici le build tourne
**sur le serveur de production** : ces paquets sont donc nécessaires au
déploiement lui-même. Les laisser en `devDependencies` a coûté deux échecs de
build consécutifs sur :

```
Error: Cannot find module '@tailwindcss/postcss'
```

parce que l'installation les retirait. Un `npm install` sur ce serveur affiche
d'ailleurs `removed 318 packages` : npm y est configuré pour omettre les
dépendances de développement, via `NODE_ENV=production` dans l'environnement
ou `omit=dev` / `production=true` dans un `.npmrc`.

Pour voir laquelle des deux :

```bash
echo "NODE_ENV=$NODE_ENV"
npm config get omit
npm config get production
```

Avec ce classement, `npm ci` suffit et le build passe quelle que soit cette
configuration. Les outils qui ne servent qu'au développement (ESLint, Vitest,
drizzle-kit, tsx) restent en `devDependencies` : ils ne sont pas nécessaires
pour construire ni pour servir.

**Attention** : un `next build` qui échoue laisse `.next` inutilisable — le
message devient `Could not find a production build in the '.next' directory`
et l'ancienne version n'est plus servable. Ne lancez pas un build sur le
serveur de production sans pouvoir le mener à terme.

### Un build qui échoue alors que le paquet est bien installé

Si `next build` continue d'échouer sur un module que `ls node_modules/<paquet>`
montre pourtant présent, et que le nom de fichier de chunk cité dans l'erreur
est **identique d'un build à l'autre**, le cache Turbopack de `.next` est
périmé : il rejoue une résolution de modules faite quand le paquet était
absent. Aucune réinstallation ne le corrige, seule la suppression du cache :

```bash
rm -rf .next
npm run build
```

Le hash de chunk inchangé après un `npm ci` réussi est le signe distinctif :
un build réellement refait en produit un nouveau.

### Symptôme d'un process arrêté

Si le proxy renvoie des `500` au corps vide et **sans en-tête
`Content-Type`** sur toutes les routes dynamiques, alors que les fichiers de
`public/` répondent `200`, c'est que le process Next ne répond pas : le proxy
renvoie sa propre erreur. Les navigateurs mobiles proposent alors de
« télécharger » la page, faute de type de contenu à afficher. Regardez
`pm2 logs tokrouter --err --lines 30`, la cause est en tête de trace.

Le rate limiting et les compteurs associés sont stockés en base
(`rate_limit_counters`) précisément pour rester corrects en cluster
multi-process — ne pas passer en mode single-instance sans en tenir compte
si vous changez cette architecture.

## Travaux planifiés

`/api/cron/maintenance` (POST, `Authorization: Bearer $CRON_SECRET`) enchaîne :

- l'anonymisation des comptes dont le délai de restauration de 14 jours est
  écoulé — sans ce passage, un compte « supprimé » reste indéfiniment en base
  avec son e-mail et son IP ;
- la purge des conversations, journaux d'usage, journaux techniques et
  écritures comptables au-delà des durées configurées dans
  Admin → Maintenance, qui sont aussi celles affichées sur la politique de
  confidentialité ;
- la suppression des sessions et jetons expirés et des compteurs de débit
  obsolètes ;
- la synchronisation du catalogue de modèles depuis OpenRouter, pour que le
  tarif affiché sur /models reste celui appliqué (CGV, section 7).

Une fois par jour suffit :

```cron
0 4 * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  https://tokrouter.mattok.ch/api/cron/maintenance
```

La route renvoie `207` si une étape a échoué, avec le détail par étape, pour
qu'un planificateur puisse alerter sans masquer ce qui a fonctionné. Le même
traitement est déclenchable manuellement depuis Admin → Maintenance.

## Sonde de santé

`GET /api/health` renvoie `200` si l'instance répond, que sa base est
joignable **et** que le schéma porte bien les objets que le code lit. Non
authentifiée et sans détail de configuration : utilisable directement comme
*health check* d'équilibreur de charge ou de supervision. Les dépendances
externes (OpenRouter, Stripe) n'y sont volontairement pas testées — leur panne
ne justifie pas de retirer l'instance du pool, et /status les expose déjà pour
les visiteurs.

Deux formes de `503` :

```jsonc
{ "status": "unhealthy", "database": "unreachable" }

{ "status": "unhealthy", "database": "schema-outdated",
  "missing": ["user.anonymized_at"],
  "remediation": ["migrations/20260830_content_and_anonymization.sql"] }
```

Le contrôle de schéma a été ajouté après un incident où cette sonde répondait
`200` pendant que **toutes** les pages échouaient en 500 : un `select 1`
réussit parfaitement sur une base au schéma périmé. La liste des objets
contrôlés vit dans `src/lib/schema-check.ts` ; elle ne couvre pas tout le
schéma (Drizzle en reste la source de vérité), seulement les objets dont
l'absence casse une page entière.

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

### Ce qui arrive quand l'étape est oubliée

Ce n'est pas une dégradation locale, et c'est contre-intuitif : **une seule
colonne nullable absente met le site entier hors ligne.** Better Auth
sélectionne toutes les colonnes déclarées sur `user` à chaque `getSession()`,
et la session est résolue sur toutes les pages. Le serveur démarre
normalement, puis chaque requête échoue :

```
severity: 'ERROR', code: '42703', position: '133', routine: 'errorMissingColumn'
⨯ [Error [APIError]: Failed to get session] { code: 'FAILED_TO_GET_SESSION' }
```

`42703` est `undefined_column`. La `position` désigne le caractère fautif dans
la requête : c'est elle qui identifie la colonne, le message ne la nomme pas.
Le réflexe utile est de demander le schéma réel plutôt que de deviner :

```bash
psql "$DATABASE_URL" -c '\d "user"'
curl -fsS https://tokrouter.mattok.ch/api/health   # nomme directement ce qui manque
```

Correctif : appliquer le fichier SQL manquant (ou `npm run db:push`), puis
`pm2 reload tokrouter`.

## Migrations à appliquer avant déploiement

`migrations/20260830_content_and_anonymization.sql` — ajoute `anonymized_at`
sur `user` (cycle de vie des comptes, voir « Travaux planifiés ») et crée
`changelog_entries` et `subprocessors`, qui portent les contenus de
/changelog et /providers désormais gérés depuis l'administration. Sans elle,
**toutes les pages échouent en 500** — c'est la panne décrite juste au-dessus.
Le fichier est entièrement idempotent (`IF NOT EXISTS`) : il peut être rejoué
sans risque, y compris sur une base déjà à jour par `db:push`. Enchaînez avec
`npm run db:seed-content`, qui amorce les deux tables si elles sont vides.

`migrations/20260830_better_auth_issuer.sql` — Better Auth 1.7 rattache
l'identité d'un compte à son émetteur et exige une colonne `issuer` sur
`account`. Sans elle, **toute inscription échoue en 500**. `db:push` ne peut
pas l'ajouter seul sur une base peuplée (colonne NOT NULL sans valeur par
défaut) : appliquez le fichier SQL, qui ajoute la colonne, remplit les lignes
existantes puis pose la contrainte et l'index unique.

La version de `better-auth` est épinglée exactement dans `package.json`
(pas de `^`) : c'est précisément une plage permissive qui a laissé une montée
de version majeure casser l'inscription sans changement de code.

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

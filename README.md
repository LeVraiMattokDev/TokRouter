# TokRouter

Plateforme SaaS d'accès aux modèles d'IA via [OpenRouter](https://openrouter.ai) :
interface de chat type ChatGPT, abonnement obligatoire (Stripe), système de
crédits, API compatible OpenAI avec clés personnelles, panneau d'administration
complet. Interface FR/EN.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind 4)
- **PostgreSQL** + Drizzle ORM
- **Better Auth** (email/mot de passe)
- **Stripe** (abonnements + webhooks)
- **next-intl** (FR/EN)

## Chat multimodal et fichiers

L'interface de chat prend en charge les usages suivants :

- envoi d'images aux modèles vision et création d'images via l'outil serveur OpenRouter ;
- extraction de PDF, DOCX, PPTX, XLSX, ODT, ODS, ODP, ZIP et de nombreux formats de texte ou de code ;
- rendu Markdown enrichi, téléchargement des blocs de code et preview isolée pour HTML, CSS, JavaScript et SVG ;
- export des réponses en PDF, DOCX, Markdown, texte et HTML ;
- dépôt de 8 fichiers maximum, 20 Mo par fichier et 40 Mo au total.

Les formats binaires anciens ou propriétaires non extractibles sont acceptés sans provoquer d'erreur, mais leur contenu n'est pas inventé. Le modèle reçoit leur nom, leur type et leur taille ainsi qu'un avertissement explicite.

## Démarrage

```bash
# 1. Base de données
docker compose up -d

# 2. Variables d'environnement
#    OPENROUTER_API_KEY  -> https://openrouter.ai/settings/keys
#    STRIPE_SECRET_KEY   -> https://dashboard.stripe.com/test/apikeys
#    STRIPE_WEBHOOK_SECRET (voir section Webhooks)
#    ADMIN_EMAIL         -> l'inscription avec cet email donne le rôle admin
cp .env.example .env   # puis remplacer les valeurs d'exemple nécessaires

# 3. Schéma de base
npm run db:push

# 4. Lancer
npm run dev
```

## Mode développement (sans Stripe)

Avec `DEV_MODE=true` dans `.env` (ou si `STRIPE_SECRET_KEY` est vide), les clés
Stripe ne sont pas nécessaires :

- Le bouton « S'abonner » simule le paiement : abonnement actif 30 jours et
  crédits du plan accordés immédiatement.
- La création de plans dans l'admin ne crée pas de produit Stripe.
- Le portail de facturation et le webhook sont désactivés.

Mettre `DEV_MODE=false` (avec de vraies clés Stripe) pour la production.

## Mise en route fonctionnelle

1. **S'inscrire** avec l'email défini dans `ADMIN_EMAIL` → rôle admin automatique.
2. **Admin → Modèles** : cliquer « Synchroniser depuis OpenRouter », puis activer
   les modèles à exposer aux clients.
3. **Admin → Plans** : créer les plans (nom, prix €/mois, crédits/mois). Le
   produit et le prix Stripe sont créés automatiquement.
4. **Admin → Paramètres** : régler la marge globale (%) appliquée sur le coût
   OpenRouter de chaque requête.
5. Les utilisateurs s'inscrivent, choisissent un plan (obligatoire), et
   reçoivent leurs crédits à chaque facture payée.

## Crédits et facturation

- 1 crédit = 1 USD de valeur facturée.
- Chaque requête débite `coût OpenRouter × (1 + marge/100)` — le coût exact
  est fourni par OpenRouter (usage accounting), y compris en streaming.
- Le solde et l'historique (ledger `credit_transactions`) sont visibles dans
  Paramètres ; l'admin peut ajuster manuellement le solde d'un utilisateur.
- Solde ≤ 0 → requêtes refusées (HTTP 402) jusqu'au prochain renouvellement.

## API compatible OpenAI

Les clients créent leurs clés (`sk-tok-…`) dans **Paramètres → Clés API**.

```bash
curl https://votre-domaine/api/v1/chat/completions \
  -H "Authorization: Bearer sk-tok-..." \
  -H "Content-Type: application/json" \
  -d '{"model": "openai/gpt-4o-mini", "messages": [{"role": "user", "content": "Salut !"}], "stream": true}'
```

Fonctionne avec tout SDK OpenAI en changeant la `baseURL` :

```python
from openai import OpenAI
client = OpenAI(base_url="https://votre-domaine/api/v1", api_key="sk-tok-...")
```

Endpoints : `POST /api/v1/chat/completions` (streaming inclus), `GET /api/v1/models`.

### API compatible Anthropic (Claude Code, SDK Anthropic)

`POST /api/v1/messages` traduit l'API Anthropic Messages (system, tools,
tool_use/tool_result, streaming SSE) vers OpenRouter. Pour brancher Claude
Code sur TokRouter :

```bash
export ANTHROPIC_BASE_URL=https://votre-domaine/api
export ANTHROPIC_AUTH_TOKEN=sk-tok-...
export ANTHROPIC_MODEL=anthropic/claude-sonnet-4.5   # n'importe quel modèle activé
claude
```

### Contrat de droits PinLLM

PinLLM peut synchroniser ses fonctionnalités depuis TokRouter avec une clé API
existante. L'endpoint ne retourne ni PII, ni balance, ni facturation, ni
contenu de conversation : seulement un document court, signé Ed25519.

```bash
curl https://votre-domaine/api/v1/pinllm/entitlements \
  -H "Authorization: Bearer sk-tok-..." \
  -H "Accept: application/json"
```

`GET /api/v1/pinllm/keys` expose les clés publiques nécessaires à la
vérification. PinLLM doit conserver le dernier document signé jusqu'à son
expiration si TokRouter est momentanément indisponible, et ne doit jamais
interpréter une indisponibilité réseau comme un retrait de licence.

Un abonnement TokRouter ne devient pas une licence PinLLM automatiquement.
L'administrateur doit créer un mapping explicite et versionné dans
**Admin → PinLLM**. Voir `docs/droits-pinllm.md` et
`docs/openapi/pinllm-entitlements.yaml`.

### Mises à jour PinLLM

TokRouter héberge aussi les builds signés du client desktop. **Admin → PinLLM
· Updates** permet d'uploader un installeur Windows (`.exe`) avec sa version
et sa signature Ed25519 (fichier `.sig` généré par le pipeline de release
PinLLM). PinLLM interroge périodiquement l'endpoint public suivant, sans
authentification :

```bash
curl "https://votre-domaine/api/v1/pinllm/updates/latest.json?target=windows&arch=x86_64&current_version=0.1.0"
```

`204` si aucune mise à jour n'est disponible, `200` avec un manifeste
signature+URL sinon. Voir `docs/pinllm-updates.md`.

## Réinitialisation de mot de passe

Depuis la page de connexion, un utilisateur peut demander un lien de
réinitialisation (`/forgot-password`). L'e-mail est envoyé via SMTP :

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM="TokRouter <no-reply@votre-domaine.com>"
```

Sans `SMTP_HOST`, l'e-mail n'est pas réellement envoyé : le lien est affiché
dans les logs serveur (pratique en développement).

## Page publique des modèles & rate limit

`/models` liste tous les modèles activés (nom, identifiant API, prix en
crédits par million de tokens, frais fixe éventuel, accès gratuit) ainsi que
la limite de débit API en vigueur. Cette limite (requêtes/minute par clé API,
appliquée sur `/api/v1/chat/completions`, `/api/v1/messages` et
`/api/v1/messages/count_tokens`) se règle dans **Admin → Paramètres**
(`api_rate_limit_per_minute`, 60 par défaut). Le compteur est stocké en base
(table `rate_limit_counters`) pour rester correct avec PM2 en mode cluster.

## Webhooks Stripe

En développement :

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
# copier le whsec_... affiché dans STRIPE_WEBHOOK_SECRET
```

En production : créer un endpoint sur `https://votre-domaine/api/stripe/webhook`
avec les événements `customer.subscription.*` et `invoice.paid`.

## Scripts

| Commande            | Rôle                                    |
| ------------------- | ---------------------------------------- |
| `npm run dev`       | Serveur de développement                |
| `npm run build`     | Build production                        |
| `npm run lint`      | ESLint (eslint-config-next)             |
| `npm run test`      | Tests unitaires (Vitest, sans base de données) |
| `npm run db:push`   | Applique le schéma Drizzle              |
| `npm run db:studio` | Explorateur de base (Drizzle)           |

## Documentation interne

`ARCHITECTURE.md`, `SECURITY.md`, `PRICING_AND_CREDITS.md`, `PROVIDERS.md`,
`DEPLOYMENT.md` et `LEGAL_REVIEW_REQUIRED.md` décrivent respectivement
l'architecture réelle, l'état de la sécurité, le calcul exact des crédits,
la gestion des sous-traitants (`/providers`), le déploiement, et les points
juridiques en attente d'une décision humaine.

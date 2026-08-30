# Sécurité

État réel des mesures de sécurité, pour référence lors d'un audit ou d'une
revue de code. Signalez toute vulnérabilité à contact@mattok.ch plutôt que
publiquement.

## Authentification et sessions

- Better Auth (email/mot de passe), mots de passe hachés, session revoquée
  au reset de mot de passe (`revokeSessionsOnPasswordReset: true`).
- Limitation d'inscription : 3 comptes maximum par IP toutes les 15 minutes
  (`src/lib/auth.ts`, hook `user.create.before`).
- Un compte dont la suppression est programmée (`deletionScheduledFor`) est
  immédiatement traité comme déconnecté par `getSession`, même si une
  session existe encore en base.

## Clés API

- Format `sk-tok-…` (OpenAI) / `sk-ant-tok-…` (Anthropic), 32 octets
  aléatoires (`crypto.randomBytes`), jamais stockées en clair : seul le
  hash SHA-256 (`keyHash`) est persisté (`src/lib/api-keys.ts`).
- La valeur en clair n'est renvoyée qu'une fois, à la création.
- Une clé n'est valable que si son propriétaire est payant (abonné ou solde
  positif) ; sinon toutes ses clés sont supprimées à la prochaine
  vérification.
- Toute perte d'abonnement (webhook `customer.subscription.*` en statut non
  actif) supprime immédiatement les clés API de l'utilisateur.

## Fournisseurs personnalisés

- Un admin peut ajouter un fournisseur compatible API OpenAI (Admin →
  Fournisseurs) pour router des modèles absents d'OpenRouter. Sa clé API est
  chiffrée avant stockage (AES-256-GCM, `src/lib/crypto.ts`), jamais
  conservée en clair en base.
- Clé de chiffrement dérivée de `PROVIDER_KEY_ENCRYPTION_SECRET`
  (`scryptSync`, non versionnée) : changer cette variable rend illisibles
  les clés déjà stockées.
- Un modèle rattaché à un fournisseur personnalisé n'a pas de coût
  OpenRouter en repli : `calculateCredits` lève une erreur plutôt que de
  facturer 0 si son tarif crédits (in/out) n'est pas explicitement défini
  (`src/lib/openrouter.ts`).
- La suppression d'un fournisseur est bloquée tant que des modèles y sont
  encore rattachés (`deleteProviderAction`), pour éviter des modèles orphelins
  routés silencieusement vers rien.

## Facturation et paiement

- Signature des webhooks Stripe vérifiée (`stripe.webhooks.constructEvent`
  avec `STRIPE_WEBHOOK_SECRET`) ; requête rejetée (400) si absente ou
  invalide.
- Idempotence par `ref` unique sur chaque octroi de crédits (voir
  `PRICING_AND_CREDITS.md`) : aucun double crédit possible, y compris en cas
  de re-livraison d'un webhook.
- Le débit de crédits n'a jamais lieu avant une réponse fournisseur
  réussie : pas de double débit possible sur une requête en échec ou
  streaming interrompu.
- Mode développement (`DEV_MODE=true` ou absence de clé Stripe hors
  production) : impossible d'activer silencieusement ce mode en production
  réelle (`isDevMode()` vérifie explicitement `NODE_ENV !== "production"`).

## Limitation de débit

- Fenêtre fixe d'une minute, compteur stocké en base (table
  `rate_limit_counters`), donc correct en cluster PM2 multi-process (voir
  `ecosystem.config.js`, `exec_mode: "cluster"`).
- Appliquée sur `/api/v1/chat/completions`, `/api/v1/messages` et
  `/api/v1/messages/count_tokens`, par clé API. Limite configurable par
  l'admin, publique sur `/models`.
- Pas de limitation dédiée sur les tentatives de connexion (`/login`) au-delà
  de ce que Better Auth applique par défaut — à vérifier si des abus sont
  constatés.

## Entrées utilisateur

- Les pièces jointes (`src/lib/attachments.ts`) sont limitées en nombre et
  en taille ; le texte est extrait côté serveur avant d'être ajouté au
  contexte du modèle.
- Les slugs de documentation sont validés par une regex stricte
  (`SLUG_PATTERN`) avant toute lecture/écriture de fichier, ce qui empêche
  la traversée de répertoire (`../`) lors de la création/renommage d'une
  page depuis l'admin.

## En-têtes de sécurité HTTP

Définis dans `next.config.ts` pour toutes les routes :

- `Content-Security-Policy` — `default-src 'self'`, aucun script tiers,
  `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`,
  `frame-ancestors 'none'`.
- `Strict-Transport-Security` (production uniquement, 2 ans, `preload`).
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy` (caméra, micro, géolocalisation, paiement, USB refusés),
  `Cross-Origin-Opener-Policy` et `Cross-Origin-Resource-Policy` en
  `same-origin`.
- `poweredByHeader: false` — la version de Next n'apparaît plus dans les
  réponses.
- Les réponses `/api/*` sont en `no-store` et `X-Robots-Tag: noindex`.

**Limite connue** : `script-src` autorise `'unsafe-inline'`. L'aperçu de code
du chat est une iframe `srcdoc`, et une iframe `srcdoc` hérite de la CSP du
document parent : une politique par nonce empêcherait le JavaScript
prévisualisé de s'exécuter, c'est-à-dire la fonctionnalité elle-même. Le
contenu prévisualisé reste isolé par `sandbox="allow-scripts"` (origine
opaque : ni cookies, ni accès au DOM parent) et par sa propre CSP interne
(`previewDocument`). Passer à une politique par nonce suppose d'abord de
déplacer cet aperçu vers une route dédiée servie avec sa propre politique.
`'unsafe-eval'` n'est ajouté qu'en développement, où React s'en sert pour
reconstruire les piles d'appel.

## Validation de la configuration au démarrage

`src/instrumentation.ts` contrôle la configuration de production
(`src/lib/env.ts`) avant le premier traitement de requête, sur deux niveaux.

**Bloquant** : uniquement ce sans quoi aucune page ne peut être servie —
`DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, `BETTER_AUTH_URL`, un
`BETTER_AUTH_SECRET` réellement fort (32 caractères minimum, pas la valeur
d'exemple), et des URL publiques en `https://` (un cookie `Secure` n'est pas
renvoyé sur `http://`).

**Avertissement** : Stripe, OpenRouter, SMTP, PinLLM, `CRON_SECRET`,
`DEV_MODE` resté à `true`. Journalisés, jamais bloquants.

La frontière entre les deux est une décision de sécurité, pas de confort : une
première version rangeait le secret PinLLM parmi les variables obligatoires,
et le site entier est tombé en production alors que seules trois routes en
dépendaient. Refuser de servir est justifié quand l'instance ne peut de toute
façon rien servir de correct ; au-delà, la disponibilité l'emporte. N'ajoutez
une variable à la liste bloquante qu'à cette condition.

## Conservation et effacement des données

- Un compte supprimé est désactivé immédiatement puis **anonymisé** après le
  délai de restauration de 14 jours (`src/lib/maintenance.ts`) : identifiants
  de connexion, sessions, clés API, conversations, pièces jointes et
  réclamations de codes sont supprimés ; l'e-mail est remplacé par une adresse
  en `.invalid` (domaine réservé RFC 2606, jamais routable), l'IP effacée.
- La ligne `user` n'est pas supprimée : `credit_transactions` la référence en
  `on delete cascade`, et une suppression emporterait le grand livre
  comptable, conservé bien plus longtemps par obligation légale. C'est ce que
  demandent simultanément le droit à l'effacement et l'obligation comptable.
- Les durées de conservation sont configurées dans Admin → Maintenance et
  lues à la fois par la purge et par la politique de confidentialité : une
  durée annoncée ne peut plus diverger de la purge appliquée.
- La purge est déclenchée par `/api/cron/maintenance`, protégé par un secret
  partagé comparé en temps constant, réservé à POST. Sans `CRON_SECRET`
  configuré, la route refuse tout appel plutôt que de laisser une porte de
  suppression de données ouverte.

## Vérification d'adresse e-mail

Activée dès qu'un serveur SMTP est configuré (`requireEmailVerification`).
Sans SMTP, elle reste désactivée : l'exiger sans envoi possible bloquerait
définitivement toute inscription.

## Autres dépendances

`npm audit` ne signale plus de vulnérabilité de sévérité haute. Restent
quatre alertes modérées portant toutes sur `esbuild`, tiré par `drizzle-kit`
— une **dépendance de développement**. La faille concerne le serveur de
développement d'esbuild, qui n'est jamais lancé ici, et le correctif proposé
(`npm audit fix --force`) ferait retomber `drizzle-kit` de 0.31 à 0.18, une
régression majeure de l'outil de schéma. Non appliqué délibérément.

`better-auth` est épinglé exactement (`1.7.2`, sans `^`). La plage permissive
précédente (`^1.6.23`) a laissé une montée de version introduire une colonne
obligatoire sur `account` et casser toute inscription sans le moindre
changement de code — voir `migrations/20260830_better_auth_issuer.sql`.

## Non audité

- Pas de test de charge/abus sur le rate limiting ou l'inscription.
- Pas de limitation dédiée sur les tentatives de connexion au-delà de ce que
  Better Auth applique par défaut.

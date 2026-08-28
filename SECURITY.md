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
- Changement de mot de passe en libre-service (Paramètres → Mot de passe) :
  passe par Better Auth (`/change-password`), qui revérifie le mot de passe
  actuel côté serveur, avec `revokeOtherSessions` toujours activé.
- Réinitialisation par un admin (`setUserPasswordAction`) : hachage délégué à
  Better Auth (`auth.$context.password.hash`, jamais un hachage maison),
  longueur minimale de 8 caractères, et suppression de toutes les sessions de
  l'utilisateur ciblé dans la même transaction. L'action est réservée aux
  administrateurs (`requireAdmin`) ; le mot de passe n'est jamais journalisé.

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
- Fichiers produits par un modèle (`POST /api/files/render`) : session
  requise, extensions limitées à une liste blanche documentaire (aucun
  exécutable, script ou archive), nom de fichier normalisé (chemins et
  caractères de contrôle retirés), contenu plafonné, et réponse toujours
  servie en `Content-Disposition: attachment` avec `X-Content-Type-Options:
  nosniff` — un HTML généré par un modèle ne s'exécute jamais sur notre
  origine. Le contenu n'est ni stocké ni partagé : il ne repart que vers
  l'utilisateur qui l'a envoyé.
- Images d'une conversation (`GET /api/files/{images,attachments}/<id>`) :
  identifiant validé comme UUID puis jointure jusqu'à `conversations.user_id`
  — connaître l'identifiant ne suffit jamais à lire l'image d'un autre
  utilisateur. Le type MIME servi est restreint à une liste blanche
  (`image/png|jpeg|webp|gif`) plutôt que repris tel quel depuis la base, et la
  réponse est marquée `Cache-Control: private`.
- Seules des data URLs sont acceptées comme images générées : une URL distante
  renvoyée par un fournisseur n'est jamais stockée ni affichée (pas de
  traceur tiers chargé depuis la page de conversation).

## Vulnérabilité connue à traiter : `nodemailer`

`npm audit` signale `nodemailer <=9.0.0` (dépendance **directe**, utilisée
par `src/lib/mailer.ts` pour l'email de réinitialisation de mot de passe)
comme vulnérable — **sévérité haute** : injection de commande SMTP, injection
CRLF dans les en-têtes, SSRF via l'option `raw`, validation TLS incorrecte
en OAuth2. Le correctif (`nodemailer@9.0.3`) est une **mise à jour majeure
(6 → 9)** susceptible de casser l'API actuellement utilisée dans
`mailer.ts` ; il n'a pas été appliqué automatiquement dans cette session
(`npm audit fix --force` aurait forcé cette mise à jour majeure sans
vérification possible de l'envoi réel d'emails ici, faute de serveur SMTP
configuré). **À traiter en priorité** : migrer vers `nodemailer@9.x` en
testant l'envoi réel (reset de mot de passe) avant déploiement.

## Autres dépendances

`npm audit` signale aussi une vulnérabilité modérée dans une version de
`postcss` utilisée en interne par Next.js lui-même (pas une dépendance
directe du projet) ; le correctif proposé forcerait un retour à une version
ancienne de Next et n'est pas pertinent tant que Next.js n'a pas publié de
patch compatible.

## Non audité dans cette session

- Pas de Content-Security-Policy explicite configurée dans
  `next.config.ts` : à évaluer selon les besoins (scripts tiers utilisés :
  Buy Me a Coffee, cdn.buymeacoffee.com pour l'image du bouton).
- Pas de test de charge/abus sur le rate limiting ou l'inscription.

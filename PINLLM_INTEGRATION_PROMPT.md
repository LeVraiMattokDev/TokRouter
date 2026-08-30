# Prompt pour la session Claude Code du dépôt PinLLM

Ce fichier contient le brief à donner tel quel à une session Claude Code
travaillant sur le dépôt de l'application desktop PinLLM (Rust). Il décrit le
contrat **réellement implémenté** côté TokRouter, tel qu'il tourne aujourd'hui —
pas une cible. Chaque forme de réponse et chaque code d'erreur ci-dessous ont
été relevés dans `src/app/api/v1/pinllm/*` et `src/lib/pinllm-entitlements.ts`.

Copiez tout ce qui suit la ligne de séparation.

---

Tu travailles sur PinLLM, l'application desktop (Rust) de l'écosystème
PinStudio. Le service web TokRouter est déjà en place et expose un contrat de
droits signé que PinLLM doit consommer. Ta mission : implémenter côté PinLLM la
partie cliente de ce contrat, aujourd'hui absente.

## Contexte

TokRouter est un revendeur d'accès aux modèles d'IA. PinLLM est l'espace de
travail local qui s'y connecte. La séparation des responsabilités est stricte :

- **TokRouter décide** de ce à quoi un compte a droit commercialement.
- **PinLLM applique** cette décision localement, et ne l'invente jamais.
- TokRouter ne reçoit **jamais** de chemin de fichier, de commande, de contenu
  de workspace, ni d'identité en clair. Les identifiants renvoyés sont opaques
  (HMAC-SHA256, encodés base64url).

## Ce que TokRouter expose déjà

Base : `https://tokrouter.mattok.ch/api/v1`. Authentification : la clé API
TokRouter de l'utilisateur, en `Authorization: Bearer sk-tok-…`. Cette clé est
créée par l'utilisateur depuis Paramètres → Clés API sur le site, et doit être
stockée par PinLLM dans le trousseau du système, jamais en clair sur disque.

### 1. `GET /pinllm/keys` — jeu de clés publiques de vérification

Public, sans authentification. `Cache-Control: public, max-age=300`.

```json
{
  "contractVersion": "2026-08-1",
  "activeKeyId": "prod-1",
  "keys": [
    { "keyId": "prod-1", "algorithm": "Ed25519", "publicKey": "<base64url de la clé publique brute>" }
  ]
}
```

Le champ `publicKey` est la composante `x` d'une JWK Ed25519 : 32 octets bruts
en base64url, directement importables par `ed25519-dalek`.

Plusieurs clés peuvent coexister pendant une rotation. PinLLM doit sélectionner
la clé dont le `keyId` correspond au `signingKeyId` de l'entitlement à vérifier,
et non systématiquement `activeKeyId`.

### 2. `GET /pinllm/entitlements` — droits signés

Authentifié. `Cache-Control: private, no-store`.

```json
{
  "contractVersion": "2026-08-1",
  "status": "active",
  "edition": "pro",
  "featureCodes": ["manualModels", "tokRouterAuto", "pinCode"],
  "issuedAt": 1756557600,
  "expiresAt": 1756558500,
  "subjectId": "<identifiant opaque du compte>",
  "keyId": "<identifiant opaque de la clé API>",
  "signingKeyId": "prod-1",
  "signature": "<base64url>",
  "signatureAlgorithm": "Ed25519"
}
```

Un entitlement inactif porte `status: "inactive"`, `edition: "free"`,
`featureCodes: ["manualModels"]` et un champ `reason` parmi :
`no_entitlement`, `plan_not_entitled`, `subscription_ended`,
`payment_required`, `key_revoked`. Il peut aussi porter `effectiveAt`.

Éditions possibles : `free`, `pro`, `team`.

Codes de fonctionnalités possibles (liste fermée, à refléter telle quelle) :
`manualModels`, `tokRouterAuto`, `pinCode`, `council`, `advancedVault`,
`smartCompression`, `contextDebugger`, `replayCompareMerge`, `mcp`, `skills`,
`localModels`, `advancedAnalytics`, `sharedWorkspaces`, `roles`,
`sharedBudgets`, `auditLogs`.

**Vérification de la signature.** Le message signé est la sérialisation JSON
canonique de la charge utile **sans** `signature` ni `signatureAlgorithm`, avec
les clés dans cet ordre exact et `featureCodes` trié par ordre lexicographique
croissant :

```
contractVersion, status, edition, featureCodes, issuedAt, expiresAt,
subjectId, keyId, signingKeyId, [reason], [effectiveAt]
```

`reason` et `effectiveAt` ne figurent dans le message que s'ils sont présents et
non nuls. Aucun espace, aucune indentation — l'équivalent exact de
`JSON.stringify` sur un objet construit dans cet ordre. La référence est
`canonicalizeEntitlement()` dans `src/lib/pinllm-entitlements.ts` côté
TokRouter : reproduis-la à l'octet près, une divergence d'ordre ou d'espacement
invalide toutes les signatures.

### 3. `GET /pinllm/permissions?capability=local_tools&action=<action>`

Authentifié. À interroger **avant** toute action locale sensible.

Actions reconnues : `create_file`, `edit_file`, `apply_patch`, `move_path`,
`delete_path`, `execute_command`, `git_commit`, `plugin_tool`. Toute autre
valeur renvoie 400.

```json
{ "contractVersion": 1, "allowed": true, "expiresAt": 1756558500, "reasonCode": "pin_code_entitled" }
```

`reasonCode` vaut `pin_code_entitled` ou `pin_code_not_entitled`.

### 4. Catalogue et inférence

- `GET /models` — catalogue des modèles activés, format OpenAI.
- `POST /chat/completions` — compatible OpenAI, streaming SSE inclus.
- `POST /messages` — compatible Anthropic Messages.

Limite de débit par défaut : 60 requêtes/minute et par clé sur l'inférence,
30/minute sur les routes PinLLM. Les réponses portent les en-têtes de quota et
un `Retry-After` en cas de 429.

## Ce que tu dois implémenter côté PinLLM

### A. Client d'entitlements

Un module qui :

1. lit la clé API TokRouter depuis le trousseau du système ;
2. récupère et met en cache le jeu de clés publiques (`/pinllm/keys`) ;
3. récupère l'entitlement, **vérifie la signature Ed25519** contre la clé dont
   le `keyId` correspond à `signingKeyId`, puis contrôle `expiresAt` ;
4. persiste le dernier entitlement **valide** (signature vérifiée) pour le mode
   hors ligne ;
5. rafraîchit avant expiration — le TTL est court (900 s par défaut, réglable
   entre 60 s et 1 h côté serveur), c'est ce qui rend une révocation effective.

**Un entitlement dont la signature ne se vérifie pas doit être rejeté comme
s'il n'existait pas.** Ne jamais faire confiance au champ `status` avant
d'avoir vérifié la signature : c'est tout l'objet du contrat.

### B. Comportement en cas d'échec réseau — le point le plus important

TokRouter renvoie **503**, jamais un entitlement `inactive`, quand il ne peut
pas se prononcer (clé de signature absente, base injoignable). La distinction
est délibérée :

- **503, timeout, DNS, hors ligne** → conserver le dernier entitlement valide
  en cache et continuer à fonctionner. Désactiver les fonctions payantes parce
  que le Wi-Fi est tombé serait un bug, pas une mesure de sécurité.
- **200 avec `status: "inactive"`** → décision commerciale explicite du
  serveur : appliquer immédiatement la restriction et afficher `reason` à
  l'utilisateur.
- **401** → clé révoquée ou invalide : effacer le cache, demander une nouvelle
  clé.
- **Cache expiré ET serveur injoignable** → retomber sur l'édition `free`
  (`manualModels` seulement) en expliquant pourquoi, plutôt que de bloquer
  l'application.

**Exception, dans l'autre sens** : pour `/pinllm/permissions`, un 503 doit
**refuser** l'action locale sensible. Le message d'erreur du serveur le dit
explicitement. Autoriser une exécution de commande parce que le serveur n'a pas
pu répondre inverserait la posture de sécurité.

### C. Application des droits dans l'interface

- Une fonction non couverte par `featureCodes` doit être visiblement
  indisponible, avec la raison, et non silencieusement absente.
- L'appel à `/pinllm/permissions` précède toute action de PinCode qui touche le
  système de fichiers ou exécute une commande.
- Aucun chemin, aucune commande, aucun contenu de fichier ne doit partir vers
  TokRouter dans ces appels : seuls `capability` et `action` sont transmis.

### D. Écran de configuration

Réglages → Fournisseurs → TokRouter : saisie de la clé API, test de connexion,
affichage de l'édition et de la date d'expiration en cours, bouton de
rafraîchissement manuel. La clé va dans le trousseau du système, jamais dans un
fichier de configuration en clair ni dans un log.

### E. Tests attendus

- Vérification de signature : cas valide, signature altérée, `signingKeyId`
  inconnu, entitlement expiré.
- Canonicalisation : un vecteur de test avec `reason` et `effectiveAt`
  présents, un autre sans, et un `featureCodes` volontairement désordonné en
  entrée qui doit produire la même signature qu'ordonné.
- Dégradation : 503 → cache conservé ; `inactive` → restriction appliquée ;
  401 → cache effacé ; cache expiré + hors ligne → repli sur `free`.
- Permissions : 503 → action refusée (et non autorisée).

## Contraintes

- Rust idiomatique, cohérent avec le reste du dépôt. Regarde comment les autres
  clients HTTP et le stockage sécurisé sont déjà faits avant d'introduire une
  dépendance.
- Ne réimplémente pas Ed25519 : utilise la bibliothèque déjà présente, ou
  `ed25519-dalek` si aucune n'existe.
- La clé API ne doit apparaître ni dans un log, ni dans un rapport de crash,
  ni dans un message d'erreur affiché.
- Commence par lire le dépôt et me dire ce qui existe déjà de cette
  intégration avant d'écrire du code : une partie du client HTTP est
  peut-être déjà en place.

## Question à me poser avant de commencer

Si le contrat ci-dessus contredit ce que tu trouves dans le dépôt PinLLM
(version de contrat différente, champs supplémentaires), signale-le au lieu de
choisir toi-même : c'est TokRouter qui fait foi, et son contrat est versionné
par `contractVersion` (`2026-08-1` aujourd'hui).

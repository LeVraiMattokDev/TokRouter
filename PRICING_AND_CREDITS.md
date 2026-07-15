# Tarification et crédits

Ce document explique le calcul réel des coûts, tel qu'implémenté dans
`src/lib/openrouter.ts` (`calculateCredits`) et `src/lib/credits.ts`. Source
de vérité pour la FAQ, `/pricing`, et les pages légales.

## Unité

1 crédit = 1 USD de valeur facturée (constante produit, voir
`user.creditBalance` dans `src/db/schema.ts`). Cette valeur ne dépend pas du
modèle utilisé.

## Formule de calcul (par requête)

```
crédits_débités = frais_fixe + (tokens_entrée / 1 000 000) × tarif_entrée
                              + (tokens_sortie / 1 000 000) × tarif_sortie
```

- `frais_fixe` : `models.chatBaseCredits` si défini pour ce modèle, sinon le
  réglage global `chat_base_credits` (0 par défaut).
- `tarif_entrée` / `tarif_sortie` : si l'admin a défini un tarif custom
  (`models.promptCreditPrice` / `completionCreditPrice`, en crédits par
  million de tokens), il est utilisé tel quel. Sinon :
  `tarif = prix_openrouter_usd_par_token × 1 000 000 × (1 + marge/100)`.
- `marge` : réglage global `margin_percent` (30% par défaut), appliqué sur
  le coût exact retourné par OpenRouter (`usage.cost`), pas sur une
  estimation.

Le calcul est strictement identique en mode non-streamé et streamé : dans le
second cas, l'usage exact est extrait du dernier événement SSE contenant un
champ `usage` avant de débiter (voir `forwardChatCompletion`).

## Débit du solde

- Le débit a lieu **après** la réponse, jamais avant : en cas d'erreur
  fournisseur (4xx/5xx d'OpenRouter), aucun débit n'est effectué.
- Le solde peut devenir légèrement négatif (le débit suit la réponse), mais
  l'accès est bloqué (`HTTP 402`) dès que `creditBalance <= 0`.
- Chaque mouvement (octroi, débit, ajustement admin) est tracé dans
  `credit_transactions` avec un montant signé (positif = crédit, négatif =
  débit).

## Idempotence

Les octrois de crédits (facture Stripe payée, recharge, code de
réclamation) utilisent un champ `ref` unique
(`invoice:<id>`, `topup:<checkout_session_id>`, `claim:<code_id>:<user_id>`)
avec `ON CONFLICT DO NOTHING` : un même événement ne peut jamais créditer un
compte deux fois, même en cas de retry réseau ou de re-livraison d'un
webhook Stripe.

## Abonnement vs solde de crédits

- Un abonnement actif donne accès à tous les modèles activés + à l'API +
  aux clés API, tant que le solde n'est pas ≤ 0.
- Un solde de crédits obtenu autrement (code de réclamation) donne le même
  accès **sans abonnement**.
- Seule la recharge de crédits à la carte (`/api/stripe/topup`) exige un
  abonnement actif (`hasActiveSubscription`), montant limité entre
  `TOPUP_MIN_EUROS` et `TOPUP_MAX_EUROS` (`src/lib/pricing.ts`, 10 € – 500 €
  actuellement).

## Résiliation

Confirmé par le code (`confiscateCredits`, appelé sur annulation
d'abonnement) : le solde de crédits restant est remis à zéro immédiatement
lors d'une annulation d'abonnement, avec une écriture d'ajustement négative
dans le ledger pour traçabilité. Ce comportement est documenté publiquement
dans les CGV (`/legal/sale`) et dans l'avertissement affiché avant
confirmation d'annulation (`/settings`).

## Ce qui n'est PAS implémenté (ne pas affirmer le contraire publiquement)

- Pas de budget maximum configurable par l'utilisateur (plafond par requête,
  par jour, par clé API).
- Pas de bascule automatique vers un autre modèle en cas d'erreur
  fournisseur.
- Pas de synchronisation automatique/planifiée du catalogue de modèles : un
  admin déclenche `syncModelsAction` manuellement depuis Admin → Modèles.

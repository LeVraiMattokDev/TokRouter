---
title: "Droits PinLLM"
summary: "Accès aux fonctionnalités PinLLM signé par TokRouter."
locale: "fr"
published: true
order: 9
---

# Droits PinLLM

PinLLM peut synchroniser ses droits depuis TokRouter sans recevoir d’adresse e-mail, de facturation, de conversation, de logs IA ou de clé API.

## Contrat

`GET /api/v1/pinllm/entitlements` accepte une clé bearer TokRouter et retourne un document signé Ed25519 à durée courte. `active` rend les `featureCodes` retournés autoritaires. `inactive` demande à PinLLM de revenir à son expérience Free.

Si le service est indisponible, PinLLM conserve son dernier document signé valide jusqu’à `expiresAt`. Une erreur réseau ne doit jamais être interprétée comme un statut `inactive`.

```bash
curl https://tokrouter.mattok.ch/api/v1/pinllm/entitlements \
  -H "Authorization: Bearer sk-tok-..." \
  -H "Accept: application/json"
```

## Clés publiques et rotation

`GET /api/v1/pinllm/keys` fournit les clés publiques Ed25519. PinLLM sélectionne la clé dont `keyId` correspond à `signingKeyId` dans le droit. `publicKey` est la valeur JWK `x` encodée en base64url. La signature base64url doit être vérifiée sur le JSON canonique décrit dans `docs/openapi/pinllm-entitlements.yaml`.

Procédure de rotation :

1. Ajouter une clé privée dans `PINLLM_ENTITLEMENT_KEYS_JSON`.
2. Définir `PINLLM_ENTITLEMENT_ACTIVE_KEY_ID` vers son identifiant.
3. Conserver l’ancienne clé publique au moins pendant le TTL maximal des droits.
4. Retirer l’ancienne clé uniquement après l’expiration de tous les documents qu’elle a signés.

Ne jamais placer une clé privée dans PinLLM.

## Mapping commercial

Un plan de consommation TokRouter ne donne pas automatiquement des droits PinLLM. Un administrateur doit créer un mapping actif dans **Admin → PinLLM**. Chaque modification crée une nouvelle version et désactive le mapping précédent.

## Droits hérités d’une équipe

Un membre d’une équipe payante hérite des droits du plan de son équipe. Le mécanisme est le même que pour un abonnement personnel : c’est le mapping actif du plan de l’équipe qui fait foi, et un plan d’équipe sans mapping ne donne aucun droit.

Tous les membres reçoivent les mêmes `featureCodes`, y compris un `viewer` : il occupe un siège facturé, ces codes n’ouvrent que des surfaces de lecture, et son incapacité à dépenser la cagnotte est garantie séparément côté serveur. Une équipe impayée, résiliée ou dont la période est échue ne donne aucun droit.

### Cumul avec un abonnement personnel

Les deux peuvent coexister — on paie TokRouter à titre personnel et on rejoint l’équipe de son employeur. Le document signé porte alors **l’union des droits** :

- `featureCodes` : union des deux listes. Les deux catalogues ne se contiennent pas l’un l’autre, faire gagner une source ferait perdre une fonction déjà payée ;
- `edition` : la mieux classée des deux (`free` < `pro` < `team`). Ce n’est qu’un libellé, `featureCodes` reste la seule autorité côté client ;
- `expiresAt` : borné par la **première** échéance parmi les sources qui contribuent, pour ne jamais affirmer un droit au-delà de ce qui le porte.

Aucun champ n’a été ajouté au contrat : la version reste `2026-08-1` et les clients déjà déployés lisent ce document sans modification.

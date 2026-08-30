---
title: "Mises à jour PinLLM"
summary: "Distribution et vérification signée des builds PinLLM par TokRouter."
locale: "fr"
published: true
order: 10
---

# Mises à jour PinLLM

TokRouter héberge les builds signés de PinLLM et sert le manifeste consommé par `tauri-plugin-updater`. Cet endpoint est public et non authentifié : il ne transporte aucune donnée de compte, contrairement aux [droits PinLLM](/docs/droits-pinllm).

## Contrat

```
GET /api/v1/pinllm/updates/latest.json?target={target}&arch={arch}&current_version={version}
```

`target`/`arch` sont fournis automatiquement par PinLLM (Windows uniquement pour l'instant : `windows`/`x86_64`). Réponse `204` si aucune version plus récente n'est disponible. Réponse `200` sinon :

```json
{
  "version": "0.2.0",
  "notes": "Correctifs, nouveautés…",
  "pub_date": "2026-08-30T12:00:00.000Z",
  "url": "https://tokrouter.mattok.ch/api/v1/pinllm/updates/download/<id>",
  "signature": "untrusted comment: signature from tauri secret key…"
}
```

`GET /api/v1/pinllm/updates/download/:id` sert le binaire correspondant (streaming, pas de vérification de droits).

## Publier une version

1. `git tag vX.Y.Z && git push --tags` dans le dépôt PinLLM déclenche `.github/workflows/release.yml`, qui build et **signe** l'installeur Windows avec les secrets `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, et publie un brouillon de release GitHub (jamais rendu public — sert uniquement de stockage d'artefact signé).
2. Télécharger depuis ce brouillon l'installeur NSIS (`.exe`) et son fichier `.sig`.
3. Dans **Admin → PinLLM · Updates**, uploader ces deux fichiers avec le numéro de version et les notes de version.

Publier une nouvelle version désactive automatiquement la précédente pour la même plateforme — l'historique reste consultable, jamais écrasé.

## Sécurité

- La clé publique Ed25519 de vérification (`plugins.updater.pubkey` dans `tauri.conf.json` côté PinLLM) n'est pas secrète et est committée dans le dépôt PinLLM.
- La clé privée correspondante n'existe jamais sur TokRouter : elle ne sert qu'au moment de la signature dans le pipeline GitHub Actions de PinLLM.
- L'admin qui uploade colle le contenu du `.sig` généré par ce pipeline — TokRouter ne signe rien lui-même, il ne fait que stocker et distribuer.
- Fichier stocké en dehors de `public/`, servi en streaming, jamais interprété.

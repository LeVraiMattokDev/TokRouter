---
title: "PinLLM updates"
summary: "Signed build distribution and update checks served by TokRouter."
locale: "en"
published: true
order: 10
---

# PinLLM updates

TokRouter hosts signed PinLLM builds and serves the manifest consumed by `tauri-plugin-updater`. This endpoint is public and unauthenticated: it carries no account data, unlike [PinLLM entitlements](/en/docs/pinllm-entitlements).

## Contract

```
GET /api/v1/pinllm/updates/latest.json?target={target}&arch={arch}&current_version={version}
```

`target`/`arch` are supplied automatically by PinLLM (Windows only for now: `windows`/`x86_64`). Returns `204` when no newer version is available. Otherwise `200`:

```json
{
  "version": "0.2.0",
  "notes": "Fixes, new features…",
  "pub_date": "2026-08-30T12:00:00.000Z",
  "url": "https://tokrouter.mattok.ch/api/v1/pinllm/updates/download/<id>",
  "signature": "untrusted comment: signature from tauri secret key…"
}
```

`GET /api/v1/pinllm/updates/download/:id` streams the matching binary — no entitlement check.

## Publishing a version

1. `git tag vX.Y.Z && git push --tags` in the PinLLM repository triggers `.github/workflows/release.yml`, which builds and **signs** the Windows installer using the `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets, and publishes a GitHub release draft (never made public — used only as signed-artifact storage).
2. Download the NSIS installer (`.exe`) and its `.sig` file from that draft.
3. In **Admin → PinLLM · Updates**, upload both files along with the version number and release notes.

Publishing a version automatically deactivates the previous one for the same platform — history stays visible, never overwritten.

## Security

- The Ed25519 verification public key (`plugins.updater.pubkey` in PinLLM's `tauri.conf.json`) is not secret and is committed to the PinLLM repository.
- The matching private key never exists on TokRouter — it is only used at signing time in PinLLM's GitHub Actions pipeline.
- The uploading admin pastes the `.sig` content produced by that pipeline — TokRouter never signs anything itself, only stores and serves.
- Files are stored outside `public/`, served by streaming, never interpreted.

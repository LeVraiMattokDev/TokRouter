---
title: "PinLLM entitlements"
summary: "Signed feature access for the PinLLM desktop client."
locale: "en"
published: true
order: 70
---

# PinLLM entitlements

PinLLM can synchronize feature access from TokRouter without receiving account, billing, chat, or API-key data.

## Contract

`GET /api/v1/pinllm/entitlements` accepts a TokRouter bearer key and returns a short-lived, Ed25519-signed document. `active` means the returned `featureCodes` are authoritative. `inactive` means PinLLM must reduce access to its Free experience.

If the endpoint is unavailable, PinLLM must keep its latest valid signed document until `expiresAt`; it must not infer `inactive` from a network failure.

```bash
curl https://tokrouter.mattok.ch/api/v1/pinllm/entitlements \
  -H "Authorization: Bearer sk-tok-..." \
  -H "Accept: application/json"
```

## Verification keys and rotation

Fetch `GET /api/v1/pinllm/keys` to obtain public Ed25519 keys. Select the key whose `keyId` matches the entitlement `signingKeyId`. `publicKey` is the base64url JWK `x` value. Verify the base64url signature over the canonical JSON field order documented in `docs/openapi/pinllm-entitlements.yaml`.

Rotation procedure:

1. Add the new private key to `PINLLM_ENTITLEMENT_KEYS_JSON`.
2. Set `PINLLM_ENTITLEMENT_ACTIVE_KEY_ID` to the new key id.
3. Keep the old key in the public key set for at least the maximum entitlement TTL.
4. Remove the old key only after every previously issued entitlement has expired.

Never put a private signing key in PinLLM.

## Commercial mapping

TokRouter consumption plans do not grant PinLLM rights automatically. An administrator must create an active mapping in **Admin → PinLLM**. Every change creates a new version and deactivates the previous mapping.

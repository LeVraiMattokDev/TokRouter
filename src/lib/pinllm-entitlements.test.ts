import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  PINLLM_CONTRACT_VERSION,
  canonicalizeEntitlement,
  decidePinllmEntitlement,
  normalizeFeatureCodes,
  publicPinllmKeySet,
  signEntitlement,
  stableOpaqueIdentifierForTests,
  type PinllmUnsignedEntitlement,
} from "./pinllm-entitlements";

const previousKeyRing = process.env.PINLLM_ENTITLEMENT_KEYS_JSON;
const previousActiveKey = process.env.PINLLM_ENTITLEMENT_ACTIVE_KEY_ID;
const previousPrivateKey = process.env.PINLLM_ENTITLEMENT_PRIVATE_KEY;
const previousKeyId = process.env.PINLLM_ENTITLEMENT_KEY_ID;

afterEach(() => {
  process.env.PINLLM_ENTITLEMENT_KEYS_JSON = previousKeyRing;
  process.env.PINLLM_ENTITLEMENT_ACTIVE_KEY_ID = previousActiveKey;
  process.env.PINLLM_ENTITLEMENT_PRIVATE_KEY = previousPrivateKey;
  process.env.PINLLM_ENTITLEMENT_KEY_ID = previousKeyId;
});

describe("PinLLM entitlement contract", () => {
  it("normalizes feature codes deterministically and rejects unknown codes", () => {
    expect(normalizeFeatureCodes(["skills", "manualModels", "skills"])).toEqual([
      "manualModels",
      "skills",
    ]);
    expect(() => normalizeFeatureCodes(["not-a-feature"])).toThrow("Feature code PinLLM inconnu");
  });

  it("signs a canonical Ed25519 payload that PinLLM can verify", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const payload: PinllmUnsignedEntitlement = {
      contractVersion: PINLLM_CONTRACT_VERSION,
      status: "active",
      edition: "pro",
      featureCodes: ["skills", "manualModels"],
      issuedAt: 1_760_000_000_000,
      expiresAt: 1_760_000_900_000,
      subjectId: "subject",
      keyId: "key",
      signingKeyId: "2026-01",
    };
    const signature = signEntitlement(payload, privateKey);
    expect(
      verify(
        null,
        Buffer.from(canonicalizeEntitlement(payload)),
        publicKey,
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);

    expect(
      verify(
        null,
        Buffer.from(canonicalizeEntitlement({ ...payload, edition: "team" })),
        publicKey,
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(false);
  });

  it("keeps falsy optional fields in the signed payload, as PinLLM reconstructs them", () => {
    // PinLLM (src-tauri/src/tokrouter.rs) inclut `effectiveAt`/`reason` dès
    // qu'ils sont présents dans la réponse, sans regarder leur valeur. Les
    // omettre ici sur un simple test de véracité produirait un payload signé
    // différent de celui que le client reconstruit : signature invalide, et
    // client basculé en `unavailable` — le tout sur une valeur légale.
    const payload: PinllmUnsignedEntitlement = {
      contractVersion: PINLLM_CONTRACT_VERSION,
      status: "inactive",
      edition: "free",
      featureCodes: ["manualModels"],
      issuedAt: 1_760_000_000_000,
      expiresAt: 1_760_000_900_000,
      subjectId: "subject",
      keyId: "key",
      signingKeyId: "2026-01",
      reason: "subscription_ended",
      effectiveAt: 0,
    };
    const canonical = JSON.parse(canonicalizeEntitlement(payload));
    expect(canonical.effectiveAt).toBe(0);
    expect(canonical.reason).toBe("subscription_ended");

    // Un champ réellement absent doit rester absent : PinLLM ne l'ajoutera pas.
    const withoutOptionals = canonicalizeEntitlement({
      ...payload,
      reason: undefined,
      effectiveAt: undefined,
    });
    expect(Object.keys(JSON.parse(withoutOptionals))).not.toContain("effectiveAt");
    expect(Object.keys(JSON.parse(withoutOptionals))).not.toContain("reason");
  });

  it("derives stable opaque subject and key identifiers without exposing database ids", () => {
    const one = stableOpaqueIdentifierForTests("subject", "user-id", "test-secret");
    expect(one).toBe(stableOpaqueIdentifierForTests("subject", "user-id", "test-secret"));
    expect(one).not.toBe(stableOpaqueIdentifierForTests("key", "user-id", "test-secret"));
    expect(one).not.toContain("user-id");
  });

  it("does not grant a PinLLM edition when a paying TokRouter plan has no explicit mapping", () => {
    const { entitlement } = decidePinllmEntitlement({
      subscription: {
        planId: "plan-id",
        status: "active",
        currentPeriodEnd: new Date(1_760_100_000_000),
        cancelAtPeriodEnd: false,
      },
      subjectId: "subject",
      keyId: "key",
      signingKeyId: "2026-01",
      issuedAt: 1_760_000_000_000,
      defaultExpiresAt: 1_760_000_900_000,
    });
    expect(entitlement).toMatchObject({ status: "inactive", edition: "free", reason: "plan_not_entitled" });
  });

  it("returns Team features only from an explicit active mapping and caps expiry", () => {
    const { entitlement, mappingVersion } = decidePinllmEntitlement({
      subscription: {
        planId: "plan-id",
        status: "trialing",
        currentPeriodEnd: new Date(1_760_000_300_000),
        cancelAtPeriodEnd: true,
      },
      mapping: {
        edition: "team",
        featureCodes: ["manualModels", "sharedWorkspaces", "roles", "auditLogs"],
        version: 4,
      },
      subjectId: "subject",
      keyId: "key",
      signingKeyId: "2026-02",
      issuedAt: 1_760_000_000_000,
      defaultExpiresAt: 1_760_000_900_000,
    });
    expect(mappingVersion).toBe(4);
    expect(entitlement).toMatchObject({
      status: "active",
      edition: "team",
      featureCodes: ["auditLogs", "manualModels", "roles", "sharedWorkspaces"],
      expiresAt: 1_760_000_300_000,
      effectiveAt: 1_760_000_300_000,
      signingKeyId: "2026-02",
    });
  });

  it("reduces expired, cancelled, and unpaid subscriptions without exposing billing details", () => {
    const base = {
      planId: "plan-id",
      currentPeriodEnd: new Date(1_759_999_999_000),
      cancelAtPeriodEnd: false,
    };
    for (const [status, reason] of [["canceled", "subscription_ended"], ["past_due", "payment_required"]] as const) {
      const { entitlement } = decidePinllmEntitlement({
        subscription: { ...base, status },
        subjectId: "subject",
        keyId: "key",
        signingKeyId: "2026-01",
        issuedAt: 1_760_000_000_000,
        defaultExpiresAt: 1_760_000_900_000,
      });
      expect(entitlement).toMatchObject({ status: "inactive", edition: "free", reason });
    }
  });

  it("publishes an active key and its rotation grace key without private material", () => {
    const first = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const second = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    process.env.PINLLM_ENTITLEMENT_KEYS_JSON = JSON.stringify([
      { keyId: "2026-01", privateKey: first },
      { keyId: "2026-02", privateKey: second },
    ]);
    process.env.PINLLM_ENTITLEMENT_ACTIVE_KEY_ID = "2026-02";
    delete process.env.PINLLM_ENTITLEMENT_PRIVATE_KEY;
    delete process.env.PINLLM_ENTITLEMENT_KEY_ID;

    const keySet = publicPinllmKeySet();
    expect(keySet.activeKeyId).toBe("2026-02");
    expect(keySet.keys).toHaveLength(2);
    expect(keySet.keys.every((key) => key.algorithm === "Ed25519" && Boolean(key.publicKey && key.publicKey.length > 20))).toBe(true);
    expect(JSON.stringify(keySet)).not.toContain("PRIVATE KEY");
  });
});

describe("droits hérités d'une équipe", () => {
  const base = {
    subjectId: "subject",
    keyId: "key",
    signingKeyId: "2026-01",
    issuedAt: 1_760_000_000_000,
    defaultExpiresAt: 1_760_000_900_000,
  };
  const future = new Date(1_760_100_000_000);
  const soon = new Date(1_760_000_300_000);
  const past = new Date(1_759_999_999_000);

  const teamMapping = {
    edition: "team",
    featureCodes: ["manualModels", "sharedWorkspaces", "roles", "sharedBudgets", "auditLogs"],
    version: 7,
  };
  const proMapping = {
    edition: "pro",
    featureCodes: ["manualModels", "council", "pinCode"],
    version: 3,
  };

  const activeTeam = (role: "owner" | "admin" | "member" | "viewer") => ({
    role,
    planId: "team-plan",
    status: "active",
    currentPeriodEnd: future,
    cancelAtPeriodEnd: false,
  });

  it("accorde le plan de l'équipe à un membre, sans abonnement personnel", () => {
    const { entitlement, mappingVersion } = decidePinllmEntitlement({
      team: activeTeam("member"),
      teamMapping,
      ...base,
    });
    expect(mappingVersion).toBe(7);
    expect(entitlement).toMatchObject({ status: "active", edition: "team" });
    expect(entitlement.featureCodes).toEqual([
      "auditLogs",
      "manualModels",
      "roles",
      "sharedBudgets",
      "sharedWorkspaces",
    ]);
  });

  it("donne les mêmes droits à un viewer qu'aux autres membres", () => {
    // Le viewer occupe un siège facturé et ces codes n'ouvrent que des
    // surfaces de lecture. Son incapacité à dépenser est garantie ailleurs,
    // par `teamCan.spend` via `canSpendFromTeam` — pas en lui cachant
    // l'équipe qu'il est censé observer.
    const asViewer = decidePinllmEntitlement({ team: activeTeam("viewer"), teamMapping, ...base });
    const asMember = decidePinllmEntitlement({ team: activeTeam("member"), teamMapping, ...base });
    expect(asViewer.entitlement).toEqual(asMember.entitlement);
  });

  it("ignore une équipe impayée et retombe sur l'abonnement personnel", () => {
    const { entitlement } = decidePinllmEntitlement({
      subscription: { planId: "solo", status: "active", currentPeriodEnd: future, cancelAtPeriodEnd: false },
      mapping: proMapping,
      team: { ...activeTeam("member"), status: "past_due" },
      teamMapping,
      ...base,
    });
    expect(entitlement).toMatchObject({ status: "active", edition: "pro" });
    expect(entitlement.featureCodes).not.toContain("auditLogs");
  });

  it("ne donne rien quand l'équipe est impayée et qu'il n'y a pas d'abonnement personnel", () => {
    const { entitlement } = decidePinllmEntitlement({
      team: { ...activeTeam("member"), status: "past_due" },
      teamMapping,
      ...base,
    });
    expect(entitlement).toMatchObject({
      status: "inactive",
      edition: "free",
      reason: "payment_required",
    });
  });

  it("refuse une équipe dont la période est échue", () => {
    const { entitlement } = decidePinllmEntitlement({
      team: { ...activeTeam("member"), currentPeriodEnd: past },
      teamMapping,
      ...base,
    });
    expect(entitlement.status).toBe("inactive");
  });

  it("ne convertit pas un plan d'équipe sans mapping en droits", () => {
    const { entitlement, mappingVersion } = decidePinllmEntitlement({
      team: activeTeam("member"),
      ...base,
    });
    expect(mappingVersion).toBeNull();
    expect(entitlement).toMatchObject({ status: "inactive", reason: "plan_not_entitled" });
  });

  it("unit les droits quand équipe et abonnement personnel coexistent", () => {
    // Les deux catalogues ne se contiennent pas : Pro apporte Council et
    // PinCode, Team les espaces partagés et l'audit. Faire gagner une source
    // ferait perdre à la personne une fonction qu'elle paie.
    const { entitlement } = decidePinllmEntitlement({
      subscription: { planId: "solo", status: "active", currentPeriodEnd: future, cancelAtPeriodEnd: false },
      mapping: proMapping,
      team: activeTeam("member"),
      teamMapping,
      ...base,
    });
    expect(entitlement.edition).toBe("team");
    expect(entitlement.featureCodes).toEqual([
      "auditLogs",
      "council",
      "manualModels",
      "pinCode",
      "roles",
      "sharedBudgets",
      "sharedWorkspaces",
    ]);
  });

  it("borne l'expiration sur la première échéance des sources qui contribuent", () => {
    // Signer l'union jusqu'à la plus lointaine ferait croire au client qu'il
    // garde, après l'expiration de l'une, des droits qu'elle seule accordait.
    const { entitlement } = decidePinllmEntitlement({
      subscription: { planId: "solo", status: "active", currentPeriodEnd: soon, cancelAtPeriodEnd: true },
      mapping: proMapping,
      team: activeTeam("member"),
      teamMapping,
      ...base,
    });
    expect(entitlement.expiresAt).toBe(soon.getTime());
    expect(entitlement.effectiveAt).toBe(soon.getTime());
  });

  it("produit un payload d'équipe réellement signable et vérifiable", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ed25519");
    const { entitlement } = decidePinllmEntitlement({
      team: activeTeam("admin"),
      teamMapping,
      ...base,
    });
    const signature = signEntitlement(entitlement, privateKey);
    expect(
      verify(null, Buffer.from(canonicalizeEntitlement(entitlement)), publicKey, Buffer.from(signature, "base64url")),
    ).toBe(true);

    // Retirer un droit d'équipe doit invalider la signature.
    const tampered = {
      ...entitlement,
      featureCodes: entitlement.featureCodes.filter((code) => code !== "auditLogs"),
    };
    expect(
      verify(null, Buffer.from(canonicalizeEntitlement(tampered)), publicKey, Buffer.from(signature, "base64url")),
    ).toBe(false);
  });

  it("n'expose ni identité, ni équipe, ni facturation dans le document signé", () => {
    const { entitlement } = decidePinllmEntitlement({
      team: activeTeam("owner"),
      teamMapping,
      ...base,
    });
    // Vérifier l'absence de sous-chaînes serait piégeux : « role » apparaît
    // dans le feature code légitime « roles ». On contrôle donc le jeu de
    // clés — le contrat n'en admet pas d'autres — puis les valeurs sensibles.
    expect(Object.keys(entitlement).sort()).toEqual([
      "contractVersion",
      "edition",
      "expiresAt",
      "featureCodes",
      "issuedAt",
      "keyId",
      "signingKeyId",
      "status",
      "subjectId",
    ]);

    const values = Object.values(entitlement).flat();
    // Ni l'identifiant du plan d'équipe, ni le rôle, ne doivent transiter.
    expect(values).not.toContain("team-plan");
    expect(values).not.toContain("owner");
  });
});

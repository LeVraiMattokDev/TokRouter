import {
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  sign,
  type KeyObject,
} from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  pinllmEntitlementAuditLogs,
  pinllmPlanEntitlements,
  subscriptions,
} from "@/db/schema";
import { getPinllmEntitlementTtlSeconds } from "./settings";

export const PINLLM_CONTRACT_VERSION = "2026-08-1";

export const PINLLM_FEATURE_CODES = [
  "manualModels",
  "tokRouterAuto",
  "pinCode",
  "council",
  "advancedVault",
  "smartCompression",
  "contextDebugger",
  "replayCompareMerge",
  "mcp",
  "skills",
  "localModels",
  "advancedAnalytics",
  "sharedWorkspaces",
  "roles",
  "sharedBudgets",
  "auditLogs",
] as const;

export const PINLLM_EDITIONS = ["free", "pro", "team"] as const;

export type PinllmFeatureCode = (typeof PINLLM_FEATURE_CODES)[number];
export type PinllmEdition = (typeof PINLLM_EDITIONS)[number];
export type PinllmEntitlementStatus = "active" | "inactive";
export type PinllmInactiveReason =
  | "no_entitlement"
  | "plan_not_entitled"
  | "subscription_ended"
  | "payment_required"
  | "key_revoked";

export type PinllmUnsignedEntitlement = {
  contractVersion: typeof PINLLM_CONTRACT_VERSION;
  status: PinllmEntitlementStatus;
  edition: PinllmEdition;
  featureCodes: PinllmFeatureCode[];
  issuedAt: number;
  expiresAt: number;
  subjectId: string;
  keyId: string;
  signingKeyId: string;
  reason?: PinllmInactiveReason;
  effectiveAt?: number;
};

export type PinllmEntitlement = PinllmUnsignedEntitlement & {
  signature: string;
  signatureAlgorithm: "Ed25519";
};

type SigningKey = {
  keyId: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
};

type SigningKeyEnvironment = {
  keyId: string;
  privateKey: string;
};

/** La liste fixe, triée, évite toute dérive entre admin, API et PinLLM. */
export function normalizeFeatureCodes(values: readonly string[]): PinllmFeatureCode[] {
  const allowed = new Set<string>(PINLLM_FEATURE_CODES);
  const unknown = values.filter((value) => !allowed.has(value));
  if (unknown.length > 0) {
    throw new Error(`Feature code PinLLM inconnu : ${unknown.join(", ")}`);
  }
  return [...new Set(values)].sort() as PinllmFeatureCode[];
}

export function assertEdition(value: string): asserts value is PinllmEdition {
  if (!(PINLLM_EDITIONS as readonly string[]).includes(value)) {
    throw new Error("Édition PinLLM invalide");
  }
}

/**
 * Payload canonique, avec ordre de clés explicite, signé tel quel par Ed25519.
 *
 * La présence d'un champ optionnel se teste sur `undefined`, jamais sur sa
 * valeur : `effectiveAt: 0` est falsy, il serait donc omis ici tout en restant
 * présent dans le JSON réellement renvoyé. PinLLM, qui reconstruit ce payload
 * à partir de la réponse reçue (`src-tauri/src/tokrouter.rs`), inclurait alors
 * un champ que nous n'avons pas signé — la vérification échouerait et le
 * client basculerait en `unavailable`. Même piège avec `reason: ""`.
 */
export function canonicalizeEntitlement(payload: PinllmUnsignedEntitlement): string {
  return JSON.stringify({
    contractVersion: payload.contractVersion,
    status: payload.status,
    edition: payload.edition,
    featureCodes: [...payload.featureCodes].sort(),
    issuedAt: payload.issuedAt,
    expiresAt: payload.expiresAt,
    subjectId: payload.subjectId,
    keyId: payload.keyId,
    signingKeyId: payload.signingKeyId,
    ...(payload.reason !== undefined ? { reason: payload.reason } : {}),
    ...(payload.effectiveAt !== undefined ? { effectiveAt: payload.effectiveAt } : {}),
  });
}

function decodePrivateKey(value: string) {
  const normalized = value.trim();
  if (normalized.includes("BEGIN")) return normalized.replace(/\\n/g, "\n");
  return Buffer.from(normalized, "base64url").toString("utf8");
}

function parseSigningKey(input: SigningKeyEnvironment): SigningKey {
  if (!input.keyId || !/^[A-Za-z0-9._-]{1,80}$/.test(input.keyId)) {
    throw new Error("PINLLM key id invalide");
  }
  const privateKey = createPrivateKey(decodePrivateKey(input.privateKey));
  const publicKey = createPublicKey(privateKey);
  const exported = publicKey.export({ format: "jwk" });
  if (exported.kty !== "OKP" || exported.crv !== "Ed25519" || !exported.x) {
    throw new Error("La clé PinLLM doit être une clé Ed25519");
  }
  return { keyId: input.keyId, privateKey, publicKey };
}

function configuredSigningKeys(): { active: SigningKey; all: SigningKey[] } {
  const keyRingRaw = process.env.PINLLM_ENTITLEMENT_KEYS_JSON;
  const activeKeyId = process.env.PINLLM_ENTITLEMENT_ACTIVE_KEY_ID;
  let configured: SigningKeyEnvironment[];

  if (keyRingRaw) {
    const parsed = JSON.parse(keyRingRaw) as unknown;
    if (!Array.isArray(parsed)) throw new Error("PINLLM_ENTITLEMENT_KEYS_JSON invalide");
    configured = parsed.map((entry) => {
      if (
        !entry ||
        typeof entry !== "object" ||
        typeof (entry as SigningKeyEnvironment).keyId !== "string" ||
        typeof (entry as SigningKeyEnvironment).privateKey !== "string"
      ) {
        throw new Error("PINLLM_ENTITLEMENT_KEYS_JSON contient une clé invalide");
      }
      return entry as SigningKeyEnvironment;
    });
  } else {
    const privateKey = process.env.PINLLM_ENTITLEMENT_PRIVATE_KEY;
    const keyId = process.env.PINLLM_ENTITLEMENT_KEY_ID;
    if (!privateKey || !keyId) {
      throw new Error("Configuration de signature PinLLM indisponible");
    }
    configured = [{ keyId, privateKey }];
  }

  const all = configured.map(parseSigningKey);
  const active = all.find((key) => key.keyId === activeKeyId) ?? all[0];
  if (!active) throw new Error("Aucune clé PinLLM active");
  return { active, all };
}

export function publicPinllmKeySet() {
  const { active, all } = configuredSigningKeys();
  return {
    contractVersion: PINLLM_CONTRACT_VERSION,
    activeKeyId: active.keyId,
    keys: all.map((key) => {
      const jwk = key.publicKey.export({ format: "jwk" });
      if (!jwk.x) throw new Error("Clé publique PinLLM invalide");
      return {
        keyId: key.keyId,
        algorithm: "Ed25519" as const,
        // `x` est la clé publique Ed25519 brute encodée en base64url,
        // directement importable par les APIs crypto de PinLLM.
        publicKey: jwk.x,
      };
    }),
  };
}

function opaqueIdentifier(scope: string, value: string) {
  const secret = process.env.PINLLM_ENTITLEMENT_SUBJECT_SECRET;
  if (!secret) throw new Error("Configuration d'identifiants PinLLM indisponible");
  return createHmac("sha256", secret)
    .update(`${scope}:${value}`)
    .digest("base64url");
}

export function stableOpaqueIdentifierForTests(scope: string, value: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`${scope}:${value}`)
    .digest("base64url");
}

export function signEntitlement(
  payload: PinllmUnsignedEntitlement,
  privateKey: KeyObject,
): string {
  return sign(null, Buffer.from(canonicalizeEntitlement(payload)), privateKey).toString("base64url");
}

function inactiveEntitlement(
  subjectId: string,
  keyId: string,
  signingKeyId: string,
  issuedAt: number,
  expiresAt: number,
  reason: PinllmInactiveReason,
  effectiveAt = issuedAt,
): PinllmUnsignedEntitlement {
  return {
    contractVersion: PINLLM_CONTRACT_VERSION,
    status: "inactive",
    edition: "free",
    featureCodes: ["manualModels"],
    issuedAt,
    expiresAt,
    subjectId,
    keyId,
    signingKeyId,
    reason,
    effectiveAt,
  };
}

function inactiveReasonForSubscription(status: string | null | undefined): PinllmInactiveReason {
  if (status === "past_due" || status === "unpaid") return "payment_required";
  if (status === "canceled" || status === "incomplete_expired") return "subscription_ended";
  return "no_entitlement";
}

export type PinllmSubscriptionSnapshot = {
  planId: string | null;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export type PinllmPlanMappingSnapshot = {
  edition: string;
  featureCodes: string[];
  version: number;
};

/**
 * Politique pure, testable sans base : ni solde, ni plan TokRouter, ni statut
 * Stripe ne sont convertis implicitement en édition PinLLM. Seul un mapping
 * actif explicitement fourni peut donner un entitlement `active`.
 */
export function decidePinllmEntitlement(input: {
  subscription?: PinllmSubscriptionSnapshot;
  mapping?: PinllmPlanMappingSnapshot;
  subjectId: string;
  keyId: string;
  signingKeyId: string;
  issuedAt: number;
  defaultExpiresAt: number;
}): { entitlement: PinllmUnsignedEntitlement; mappingVersion: number | null } {
  const { subscription } = input;
  const validSubscription = Boolean(
    subscription &&
    (subscription.status === "active" || subscription.status === "trialing") &&
    (!subscription.currentPeriodEnd || subscription.currentPeriodEnd > new Date(input.issuedAt)),
  );

  if (!validSubscription || !subscription?.planId) {
    return {
      entitlement: inactiveEntitlement(
        input.subjectId,
        input.keyId,
        input.signingKeyId,
        input.issuedAt,
        input.defaultExpiresAt,
        inactiveReasonForSubscription(subscription?.status),
        subscription?.currentPeriodEnd?.getTime() ?? input.issuedAt,
      ),
      mappingVersion: null,
    };
  }

  if (!input.mapping) {
    return {
      entitlement: inactiveEntitlement(
        input.subjectId,
        input.keyId,
        input.signingKeyId,
        input.issuedAt,
        input.defaultExpiresAt,
        "plan_not_entitled",
      ),
      mappingVersion: null,
    };
  }

  assertEdition(input.mapping.edition);
  const subscriptionExpiry = subscription.currentPeriodEnd?.getTime() ?? input.defaultExpiresAt;
  return {
    entitlement: {
      contractVersion: PINLLM_CONTRACT_VERSION,
      status: "active",
      edition: input.mapping.edition,
      featureCodes: normalizeFeatureCodes(input.mapping.featureCodes),
      issuedAt: input.issuedAt,
      expiresAt: Math.min(input.defaultExpiresAt, subscriptionExpiry),
      subjectId: input.subjectId,
      keyId: input.keyId,
      signingKeyId: input.signingKeyId,
      ...(subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd
        ? { effectiveAt: subscription.currentPeriodEnd.getTime() }
        : {}),
    },
    mappingVersion: input.mapping.version,
  };
}

export async function issuePinllmEntitlement(input: {
  userId: string;
  apiKeyId: string;
}): Promise<PinllmEntitlement> {
  const issuedAt = Date.now();
  const ttlMs = (await getPinllmEntitlementTtlSeconds()) * 1000;
  const defaultExpiresAt = issuedAt + ttlMs;
  const subjectId = opaqueIdentifier("subject", input.userId);
  const keyId = opaqueIdentifier("key", input.apiKeyId);
  const { active } = configuredSigningKeys();

  const [subscription] = await db
    .select({
      id: subscriptions.id,
      planId: subscriptions.planId,
      status: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      updatedAt: subscriptions.updatedAt,
    })
    .from(subscriptions)
    .where(eq(subscriptions.userId, input.userId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);

  let mapping: PinllmPlanMappingSnapshot | undefined;
  if (subscription?.planId) {
    const [mappingRow] = await db
      .select()
      .from(pinllmPlanEntitlements)
      .where(
        and(
          eq(pinllmPlanEntitlements.planId, subscription.planId),
          eq(pinllmPlanEntitlements.active, true),
        ),
      )
      .limit(1);

    if (mappingRow) {
      mapping = {
        edition: mappingRow.edition,
        featureCodes: mappingRow.featureCodes,
        version: mappingRow.version,
      };
    }
  }

  const { entitlement: unsigned, mappingVersion } = decidePinllmEntitlement({
    subscription,
    mapping,
    subjectId,
    keyId,
    signingKeyId: active.keyId,
    issuedAt,
    defaultExpiresAt,
  });

  const entitlement: PinllmEntitlement = {
    ...unsigned,
    signature: signEntitlement(unsigned, active.privateKey),
    signatureAlgorithm: "Ed25519",
  };

  // L'audit ne doit jamais contenir de prompt, de conversation, d'e-mail ou
  // de clé API brute. Une panne d'audit ne doit pas bloquer PinLLM.
  db.insert(pinllmEntitlementAuditLogs)
    .values({
      subjectId,
      keyId,
      status: entitlement.status,
      edition: entitlement.edition,
      mappingVersion,
      issuedAt: new Date(entitlement.issuedAt),
      expiresAt: new Date(entitlement.expiresAt),
    })
    .catch(() => {});

  return entitlement;
}

/** Empreinte utile uniquement au diagnostic de configuration, jamais exposée. */
export function publicKeyFingerprint(publicKey: KeyObject) {
  return createHash("sha256")
    .update(publicKey.export({ format: "der", type: "spki" }))
    .digest("base64url");
}

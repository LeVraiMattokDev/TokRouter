import { isPayingPeriod } from "./billing-period";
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
import { getTeamMembership, type TeamRole } from "./teams";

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

/**
 * Ce que TokRouter sait de l'équipe d'une personne au moment d'émettre le
 * droit. Même forme qu'un abonnement personnel : une équipe est un
 * abonnement, simplement payé au siège et partagé.
 */
export type PinllmTeamSnapshot = {
  role: TeamRole;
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
 * Rang des éditions, uniquement pour choisir un libellé quand deux sources
 * accordent des droits.
 *
 * Ce n'est qu'un libellé : côté PinLLM, `featuresForEntitlements`
 * (`src/lib/features.ts`) renvoie exactement les `featureCodes` reçus et ne
 * reconstruit jamais de socle implicite depuis le nom de l'édition. Le rang
 * suit malgré tout le modèle du client, où `TEAM = PRO ∪ {sharedWorkspaces,
 * roles, sharedBudgets, auditLogs}` — `team` y est bien un sur-ensemble de
 * `pro`.
 */
const EDITION_RANK: Record<PinllmEdition, number> = { free: 0, pro: 1, team: 2 };

/** Droits accordés par une source (abonnement personnel ou équipe). */
type Grant = {
  edition: PinllmEdition;
  featureCodes: string[];
  /** Fin de la période qui porte ce droit, ou `null` si sans échéance connue. */
  periodEnd: number | null;
  /** Date de fin annoncée (résiliation programmée), sinon `null`. */
  endsAt: number | null;
  mappingVersion: number;
};

/**
 * Une période couvre-t-elle l'instant considéré ?
 *
 * L'instant est un paramètre, et non `Date.now()`, pour que la politique
 * reste une fonction pure : c'est ce qui permet de la tester sans base et
 * sans horloge. `isTeamActive` (`src/lib/teams.ts`) applique la même règle
 * sur l'heure courante — les deux doivent rester en phase.
 */
// La règle « cette source paie-t-elle à cet instant ? » vit dans
// `billing-period.ts`, partagée avec l'accès aux équipes. Ce module reste
// évaluable sans base : `billing-period` est pur et n'importe rien.
const periodCovers = isPayingPeriod;

/** Traduit une source payante + son mapping en droits, ou `null` si elle n'en donne aucun. */
function grantFrom(
  source: { planId: string | null; status: string; currentPeriodEnd: Date | null; cancelAtPeriodEnd: boolean } | undefined,
  mapping: PinllmPlanMappingSnapshot | undefined,
  at: number,
): Grant | null {
  if (!source || !mapping) return null;
  if (!source.planId) return null;
  if (!periodCovers(source.status, source.currentPeriodEnd, at)) return null;

  assertEdition(mapping.edition);
  return {
    edition: mapping.edition,
    featureCodes: mapping.featureCodes,
    periodEnd: source.currentPeriodEnd?.getTime() ?? null,
    endsAt:
      source.cancelAtPeriodEnd && source.currentPeriodEnd
        ? source.currentPeriodEnd.getTime()
        : null,
    mappingVersion: mapping.version,
  };
}

/**
 * Politique pure, testable sans base : ni solde, ni plan TokRouter, ni statut
 * Stripe ne sont convertis implicitement en édition PinLLM. Seul un mapping
 * actif explicitement fourni peut donner un entitlement `active`.
 *
 * **Cumul équipe + abonnement personnel.** Les deux peuvent coexister : on
 * paie TokRouter à titre personnel et on rejoint l'équipe de son employeur.
 * La règle retenue est l'**union des droits**, jamais un arbitrage où l'une
 * des sources écraserait l'autre :
 *
 * - `featureCodes` : union des deux listes. C'est la seule règle défendable,
 *   puisque ces codes sont ce qui ouvre réellement les fonctions côté client
 *   et que les deux catalogues ne se contiennent pas l'un l'autre — Pro
 *   apporte Council ou PinCode, Team apporte les espaces partagés et l'audit.
 *   Faire gagner une source ferait perdre à quelqu'un une fonction qu'il
 *   paie ;
 * - `edition` : la mieux classée des deux, simple libellé (voir
 *   `EDITION_RANK`) ;
 * - `expiresAt` : borné par la **première** échéance parmi les sources qui
 *   contribuent. Signer l'union jusqu'à la plus lointaine ferait croire au
 *   client qu'il conserve, après l'expiration de l'une, des droits qu'elle
 *   seule accordait.
 */
export function decidePinllmEntitlement(input: {
  subscription?: PinllmSubscriptionSnapshot;
  mapping?: PinllmPlanMappingSnapshot;
  team?: PinllmTeamSnapshot;
  teamMapping?: PinllmPlanMappingSnapshot;
  subjectId: string;
  keyId: string;
  signingKeyId: string;
  issuedAt: number;
  defaultExpiresAt: number;
}): { entitlement: PinllmUnsignedEntitlement; mappingVersion: number | null } {
  const { subscription, team } = input;
  const at = input.issuedAt;

  const personalGrant = grantFrom(subscription, input.mapping, at);

  /**
   * Tout membre d'une équipe payante hérite des droits du plan de l'équipe,
   * **y compris un `viewer`**. Trois raisons : il occupe un siège facturé au
   * même titre que les autres ; ces codes n'ouvrent que des surfaces de
   * lecture dans l'application, jamais un droit de dépense ; et la dépense
   * est refusée indépendamment côté serveur par `canSpendFromTeam`, qui
   * s'appuie sur `teamCan.spend`. Lui refuser les codes ne l'empêcherait donc
   * de rien dépenser — cela lui cacherait seulement l'équipe qu'il est censé
   * observer.
   */
  const teamGrant = grantFrom(team, input.teamMapping, at);

  const grants = [personalGrant, teamGrant].filter((grant): grant is Grant => grant !== null);

  if (grants.length === 0) {
    // Aucune source ne donne de droit. La raison décrit en priorité la
    // situation personnelle quand un abonnement existe, sinon celle de
    // l'équipe : c'est celle sur laquelle la personne peut agir.
    const hasPersonalPlanWithoutMapping =
      subscription?.planId &&
      periodCovers(subscription.status, subscription.currentPeriodEnd, at) &&
      !input.mapping;
    const hasTeamPlanWithoutMapping =
      team?.planId &&
      periodCovers(team.status, team.currentPeriodEnd, at) &&
      !input.teamMapping;

    if (hasPersonalPlanWithoutMapping || hasTeamPlanWithoutMapping) {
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

    const reasonSource = subscription ?? team;
    return {
      entitlement: inactiveEntitlement(
        input.subjectId,
        input.keyId,
        input.signingKeyId,
        input.issuedAt,
        input.defaultExpiresAt,
        inactiveReasonForSubscription(reasonSource?.status),
        reasonSource?.currentPeriodEnd?.getTime() ?? input.issuedAt,
      ),
      mappingVersion: null,
    };
  }

  const edition = grants.reduce<PinllmEdition>(
    (best, grant) => (EDITION_RANK[grant.edition] > EDITION_RANK[best] ? grant.edition : best),
    "free",
  );

  const periodEnds = grants
    .map((grant) => grant.periodEnd)
    .filter((value): value is number => value !== null);
  const expiresAt = Math.min(input.defaultExpiresAt, ...periodEnds);

  const endings = grants
    .map((grant) => grant.endsAt)
    .filter((value): value is number => value !== null);

  return {
    entitlement: {
      contractVersion: PINLLM_CONTRACT_VERSION,
      status: "active",
      edition,
      featureCodes: normalizeFeatureCodes(grants.flatMap((grant) => grant.featureCodes)),
      issuedAt: input.issuedAt,
      expiresAt,
      subjectId: input.subjectId,
      keyId: input.keyId,
      signingKeyId: input.signingKeyId,
      ...(endings.length > 0 ? { effectiveAt: Math.min(...endings) } : {}),
    },
    // L'audit ne porte qu'une version : celle de l'équipe quand elle
    // contribue, car c'est la décision commerciale la plus englobante.
    mappingVersion: (teamGrant ?? personalGrant)?.mappingVersion ?? null,
  };
}

/**
 * Mapping commercial actif d'un plan, ou `undefined`.
 *
 * Un plan sans mapping ne donne aucun droit : c'est la règle du contrat, un
 * plan de consommation TokRouter ne devient pas une licence PinLLM sans
 * décision explicite. Vaut pour un plan d'équipe comme pour un plan
 * personnel.
 */
async function activeMappingForPlan(
  planId: string | null,
): Promise<PinllmPlanMappingSnapshot | undefined> {
  if (!planId) return undefined;
  const [row] = await db
    .select()
    .from(pinllmPlanEntitlements)
    .where(
      and(
        eq(pinllmPlanEntitlements.planId, planId),
        eq(pinllmPlanEntitlements.active, true),
      ),
    )
    .limit(1);
  if (!row) return undefined;
  return { edition: row.edition, featureCodes: row.featureCodes, version: row.version };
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

  // L'appartenance à une équipe est lue par la même source de vérité que le
  // reste du produit : une seule règle décide de « quelle équipe » et « quel
  // rôle », ici comme dans le chat ou l'API.
  const membership = await getTeamMembership(input.userId);

  const [mapping, teamMapping] = await Promise.all([
    activeMappingForPlan(subscription?.planId ?? null),
    activeMappingForPlan(membership?.planId ?? null),
  ]);

  const { entitlement: unsigned, mappingVersion } = decidePinllmEntitlement({
    subscription,
    mapping,
    team: membership
      ? {
          role: membership.role,
          planId: membership.planId,
          status: membership.status,
          currentPeriodEnd: membership.currentPeriodEnd,
          cancelAtPeriodEnd: membership.cancelAtPeriodEnd,
        }
      : undefined,
    teamMapping,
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

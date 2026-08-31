import { createHash, randomBytes } from "crypto";
import { db } from "@/db";
import { apiKeys, user as userTable } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";

export type ApiKeyFormat = "openai" | "anthropic";

const KEY_PREFIX_BY_FORMAT: Record<ApiKeyFormat, string> = {
  openai: "sk-tok-",
  anthropic: "sk-ant-tok-",
};

const ACCEPTED_PREFIXES = Object.values(KEY_PREFIX_BY_FORMAT);

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function normalizeFormat(format: string): ApiKeyFormat {
  return format === "anthropic" ? "anthropic" : "openai";
}

/** Génère une clé. La clé en clair n'est retournée qu'une seule fois. */
export async function createApiKey(
  userId: string,
  name: string,
  format: ApiKeyFormat = "openai",
) {
  const normalizedFormat = normalizeFormat(format);
  const prefix = KEY_PREFIX_BY_FORMAT[normalizedFormat];
  const secret = randomBytes(32).toString("base64url");
  const key = `${prefix}${secret}`;
  const [row] = await db
    .insert(apiKeys)
    .values({
      userId,
      name,
      format: normalizedFormat,
      keyHash: hashKey(key),
      keyPrefix: key.slice(0, prefix.length + 8),
    })
    .returning();
  return { key, row };
}

/** Vérifie une clé Bearer et retourne son enregistrement, ou null. */
export async function verifyApiKey(rawKey: string) {
  if (!ACCEPTED_PREFIXES.some((prefix) => rawKey.startsWith(prefix))) {
    return null;
  }
  const [result] = await db
    .select({ apiKey: apiKeys })
    .from(apiKeys)
    .innerJoin(userTable, eq(userTable.id, apiKeys.userId))
    .where(
      and(
        eq(apiKeys.keyHash, hashKey(rawKey)),
        isNull(apiKeys.revokedAt),
        isNull(userTable.deletionScheduledFor),
      ),
    )
    .limit(1);
  const row = result?.apiKey;
  if (!row) return null;

  // Une clé API reste valable tant que son propriétaire est abonné, dispose
  // d'un solde de crédits (réclamé via un code, par exemple), ou appartient à
  // une équipe qui paie pour lui.
  //
  // L'appartenance à une équipe compte ici, et c'est essentiel : `getAccessStatus`
  // ne regarde que l'abonnement et le solde *personnels*. Un membre financé par
  // la cagnotte de son équipe est donc `isPaying: false`, et la ligne suivante
  // — un `delete`, pas une révocation — détruisait définitivement toutes ses
  // clés dès son premier appel. `checkModelAndBalance` accepte pourtant ces
  // mêmes requêtes (`if (teamDecision?.allowed) return null`) : les deux
  // fonctions se contredisaient, et c'est la destructrice qui s'exécutait en
  // premier.
  //
  // On ne teste délibérément pas `canSpendFromTeam` : un membre temporairement
  // au plafond mensuel, ou dont l'équipe est à sec, doit se voir refuser *la
  // requête* par `checkModelAndBalance` avec le motif exact — pas perdre ses
  // clés. La question posée ici est « cette personne a-t-elle encore le droit
  // de détenir une clé ? », pas « peut-elle payer cet appel-ci ? ».
  const { getAccessStatus } = await import("./session");
  const { getTeamMembership } = await import("./teams");
  const [{ isPaying }, membership] = await Promise.all([
    getAccessStatus(row.userId),
    getTeamMembership(row.userId),
  ]);
  if (!isPaying && !membership) {
    await db.delete(apiKeys).where(eq(apiKeys.userId, row.userId));
    return null;
  }

  // Mise à jour asynchrone, sans bloquer la requête
  db.update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(apiKeys.id, row.id))
    .then(
      () => {},
      () => {},
    );
  return row;
}

export async function revokeApiKey(userId: string, keyId: string) {
  await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiKeys.id, keyId), eq(apiKeys.userId, userId)));
}

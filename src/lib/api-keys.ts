import { createHash, randomBytes } from "crypto";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";

const KEY_PREFIX = "sk-tok-";

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** Génère une clé. La clé en clair n'est retournée qu'une seule fois. */
export async function createApiKey(userId: string, name: string) {
  const secret = randomBytes(32).toString("base64url");
  const key = `${KEY_PREFIX}${secret}`;
  const [row] = await db
    .insert(apiKeys)
    .values({
      userId,
      name,
      keyHash: hashKey(key),
      keyPrefix: key.slice(0, KEY_PREFIX.length + 8),
    })
    .returning();
  return { key, row };
}

/** Vérifie une clé Bearer et retourne son enregistrement, ou null. */
export async function verifyApiKey(rawKey: string) {
  if (!rawKey.startsWith(KEY_PREFIX)) return null;
  const [row] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.keyHash, hashKey(rawKey)), isNull(apiKeys.revokedAt)))
    .limit(1);
  if (!row) return null;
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

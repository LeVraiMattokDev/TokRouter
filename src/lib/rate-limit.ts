import { sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimitCounters } from "@/db/schema";
import {
  getApiRateLimitPerMinute,
  getPinllmEntitlementRateLimitPerMinute,
} from "./settings";

const WINDOW_MS = 60_000;

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: Date;
};

/**
 * Fenêtre fixe d'une minute, compteur en base (pas en mémoire) pour rester
 * correct avec PM2 en mode cluster (plusieurs process Node).
 */
async function checkRateLimit(key: string, limit: number): Promise<RateLimitResult> {
  const windowStart = new Date(Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS);
  const resetAt = new Date(windowStart.getTime() + WINDOW_MS);

  const [row] = await db
    .insert(rateLimitCounters)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimitCounters.key, rateLimitCounters.windowStart],
      set: { count: sql`${rateLimitCounters.count} + 1` },
    })
    .returning({ count: rateLimitCounters.count });

  const count = row?.count ?? 1;

  // Nettoyage occasionnel des fenêtres expirées (évite une tâche cron dédiée).
  if (Math.random() < 0.02) {
    const cutoff = new Date(Date.now() - 5 * WINDOW_MS);
    db.execute(
      sql`delete from ${rateLimitCounters} where ${rateLimitCounters.windowStart} < ${cutoff}`,
    ).catch(() => {});
  }

  return {
    allowed: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetAt,
  };
}

export async function checkApiRateLimit(key: string): Promise<RateLimitResult> {
  return checkRateLimit(key, await getApiRateLimitPerMinute());
}

/** Namespace distinct de l'API conversationnelle, mêmes en-têtes HTTP. */
export async function checkPinllmEntitlementRateLimit(key: string): Promise<RateLimitResult> {
  return checkRateLimit(
    key,
    await getPinllmEntitlementRateLimitPerMinute(),
  );
}

/**
 * Endpoint anonyme (pas de clé API) consulté périodiquement par chaque
 * install PinLLM — limite fixe par IP, pas de réglage admin nécessaire.
 */
export async function checkPinllmUpdateRateLimit(key: string): Promise<RateLimitResult> {
  return checkRateLimit(key, 20);
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt.getTime() / 1000)),
  };
}

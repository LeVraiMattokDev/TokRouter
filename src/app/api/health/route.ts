import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Sonde de santé pour l'équilibreur de charge, PM2 et la supervision.
 *
 * Volontairement minimale et non authentifiée : elle ne révèle ni version, ni
 * configuration, ni compte — seulement si cette instance peut servir du
 * trafic. Un `200` signifie « l'application répond et sa base est
 * joignable » ; tout le reste est un `503` que l'orchestrateur peut traiter
 * comme un retrait du pool.
 *
 * Les dépendances externes (OpenRouter, Stripe) ne sont volontairement pas
 * testées ici : leur indisponibilité ne justifie pas de retirer l'instance du
 * pool, et /status les expose déjà pour les visiteurs.
 */
export async function GET() {
  const startedAt = Date.now();
  try {
    await db.execute(sql`select 1`);
  } catch {
    return NextResponse.json(
      { status: "unhealthy", database: "unreachable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { status: "ok", databaseLatencyMs: Date.now() - startedAt },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

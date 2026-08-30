import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { findSchemaGaps } from "@/lib/schema-check";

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
 *
 * Le schéma est vérifié en plus de la connexion, parce qu'un `select 1` ne
 * dit pas grand-chose : en production, cette sonde a répondu `200` pendant
 * que toutes les pages échouaient en 500 sur une colonne absente de `user`.
 * Une base joignable au schéma périmé est un serveur incapable de servir, et
 * la sonde doit le dire.
 */
export async function GET() {
  const startedAt = Date.now();
  let schemaGaps;
  try {
    await db.execute(sql`select 1`);
    schemaGaps = await findSchemaGaps();
  } catch {
    return NextResponse.json(
      { status: "unhealthy", database: "unreachable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const databaseLatencyMs = Date.now() - startedAt;

  // Les noms d'objets manquants sont renvoyés tels quels : ils figurent déjà
  // dans le schéma versionné du dépôt, et sans eux la sonde signalerait une
  // panne sans indiquer laquelle — exactement ce qui a rendu l'incident long
  // à diagnostiquer.
  if (schemaGaps.length > 0) {
    return NextResponse.json(
      {
        status: "unhealthy",
        database: "schema-outdated",
        missing: schemaGaps.map((gap) => gap.object),
        remediation: [...new Set(schemaGaps.map((gap) => gap.migration))],
        databaseLatencyMs,
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { status: "ok", databaseLatencyMs },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

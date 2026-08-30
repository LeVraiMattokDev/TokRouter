import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { formatMaintenanceReport, runMaintenance } from "@/lib/maintenance";
import { setLastMaintenanceReport } from "@/lib/settings";

export const dynamic = "force-dynamic";
// Une purge complète peut porter sur beaucoup de lignes ; la synchronisation
// du catalogue OpenRouter ajoute un appel réseau.
export const maxDuration = 300;

function isAuthorized(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  // Sans secret configuré, la route reste fermée : une purge déclenchable par
  // n'importe qui serait une porte de suppression de données ouverte.
  if (!expected || expected.trim().length < 16) return false;

  const header = request.headers.get("authorization") ?? "";
  const provided = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (provided.length === 0) return false;

  // Comparaison à temps constant : une comparaison naïve laisse deviner le
  // secret caractère par caractère.
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Travaux de maintenance planifiés (voir DEPLOYMENT.md).
 *
 * À appeler une fois par jour, par exemple :
 *   0 4 * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" \
 *     https://tokrouter.mattok.ch/api/cron/maintenance
 *
 * Réservé à POST : un GET serait déclenchable depuis un simple lien, et cette
 * route supprime des données.
 */
export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { error: { code: "unauthorized", message: "Secret de planificateur invalide ou non configuré." } },
      { status: 401 },
    );
  }

  const syncCatalog = request.nextUrl.searchParams.get("syncCatalog") !== "false";
  const report = await runMaintenance({ syncCatalog });
  console.log(formatMaintenanceReport(report));
  await setLastMaintenanceReport(report).catch(() => {
    // Le compte rendu n'est qu'un confort d'affichage : ne pas faire échouer
    // une purge réussie parce qu'on n'a pas pu l'enregistrer.
  });

  // 207 si une étape a échoué : le planificateur doit pouvoir alerter sans
  // qu'on perde le détail des étapes qui, elles, ont bien tourné.
  return NextResponse.json(report, { status: report.errors.length > 0 ? 207 : 200 });
}

import { desc } from "drizzle-orm";
import { getLocale, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { pinllmReleases } from "@/db/schema";
import { PINLLM_RELEASE_PLATFORMS } from "@/lib/pinllm-releases";
import { isMissingTableError } from "@/lib/schema-check";
import { PinllmReleasesManager } from "@/components/admin/pinllm-releases-manager";

export default async function PinllmUpdatesAdminPage() {
  const locale = await getLocale();
  setRequestLocale(locale);

  // Cette page est le seul endroit d'où l'on publie une version. La rendre
  // inaccessible parce que sa table manque enferme l'administrateur dans une
  // impasse : il voit une erreur générique, sans savoir que la migration
  // suffit. On affiche donc la consigne exacte plutôt qu'un 500.
  let rows;
  try {
    rows = await db
      .select({
        id: pinllmReleases.id,
        platform: pinllmReleases.platform,
        version: pinllmReleases.version,
        notes: pinllmReleases.notes,
        fileName: pinllmReleases.fileName,
        fileSize: pinllmReleases.fileSize,
        active: pinllmReleases.active,
        createdAt: pinllmReleases.createdAt,
      })
      .from(pinllmReleases)
      .orderBy(desc(pinllmReleases.createdAt))
      .limit(50);
  } catch (error) {
    if (!isMissingTableError(error)) throw error;
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">Auto-update PinLLM</p>
          <h2 className="mt-2 text-2xl font-semibold">Migration à appliquer</h2>
        </div>
        <div className="nb-card space-y-3 p-5 text-sm leading-relaxed">
          <p>
            La table <code>pinllm_releases</code> n’existe pas encore dans cette base. Tant qu’elle manque,
            aucune version ne peut être publiée et <code>/api/v1/pinllm/updates/latest.json</code> répond
            « aucune mise à jour » à toutes les installations de PinLLM.
          </p>
          <pre className="overflow-x-auto">
            <code>npm run db:push</code>
          </pre>
          <p className="text-muted">
            Ou appliquez <code>migrations/20260830_pinllm_releases.sql</code> si vous déployez le SQL de
            manière contrôlée. Rechargez ensuite cette page.
          </p>
        </div>
      </div>
    );
  }

  const releases = rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toLocaleString(locale),
  }));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">Auto-update PinLLM</p>
        <h2 className="mt-2 text-2xl font-semibold">Versions publiées</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Chaque upload devient la version active pour sa plateforme et remplace la précédente pour les nouveaux
          checks. Les clients PinLLM interrogent <code>/api/v1/pinllm/updates/latest.json</code> toutes les
          quelques heures. Le fichier signature (<code>.sig</code>) est généré par le pipeline de release GitHub
          Actions — voir <code>docs/pinllm-updates.md</code>.
        </p>
      </div>
      <PinllmReleasesManager platforms={[...PINLLM_RELEASE_PLATFORMS]} releases={releases} />
    </div>
  );
}

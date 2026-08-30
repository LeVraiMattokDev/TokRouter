import { desc } from "drizzle-orm";
import { getLocale, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { pinllmReleases } from "@/db/schema";
import { PINLLM_RELEASE_PLATFORMS } from "@/lib/pinllm-releases";
import { PinllmReleasesManager } from "@/components/admin/pinllm-releases-manager";

export default async function PinllmUpdatesAdminPage() {
  const locale = await getLocale();
  setRequestLocale(locale);

  const rows = await db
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

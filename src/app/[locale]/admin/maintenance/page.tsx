import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { getLocale } from "next-intl/server";
import { MaintenancePanel } from "@/components/admin/maintenance-panel";
import { getMaintenancePreview, type MaintenanceReport } from "@/lib/maintenance";
import { getLastMaintenanceReport } from "@/lib/settings";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminMaintenancePage() {
  setRequestLocale(await getLocale());

  const [preview, lastReport] = await Promise.all([
    getMaintenancePreview(),
    getLastMaintenanceReport(),
  ]);

  return (
    <div className="max-w-3xl">
      <h2 className="mb-2 text-xl font-semibold">Conservation et maintenance</h2>
      <p className="mb-8 text-sm leading-relaxed text-muted">
        Anonymisation des comptes supprimés, purge des données arrivées au terme de leur durée de
        conservation et synchronisation du catalogue de modèles.
      </p>
      <MaintenancePanel
        initialRetention={preview.retention}
        preview={{
          pendingAccountAnonymizations: preview.pendingAccountAnonymizations,
          expiredConversations: preview.expiredConversations,
          expiredUsageRecords: preview.expiredUsageRecords,
          expiredSessions: preview.expiredSessions,
          staleRateLimitCounters: preview.staleRateLimitCounters,
        }}
        lastReport={(lastReport as MaintenanceReport | null) ?? null}
        cronConfigured={Boolean(process.env.CRON_SECRET && process.env.CRON_SECRET.length >= 16)}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { getLocale } from "next-intl/server";
import { MaintenancePanel } from "@/components/admin/maintenance-panel";
import { getMaintenancePreview, type MaintenanceReport } from "@/lib/maintenance";
import { getLastMaintenanceReport } from "@/lib/settings";
import { verifySmtp } from "@/lib/mailer";
import { getSession } from "@/lib/session";
import { SmtpPanel } from "@/components/admin/smtp-panel";
import { teamScopeDiagnostics } from "@/db/team-scope";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Une ligne de diagnostic. `null` n'est pas un échec : c'est « pas vérifiable
 * ici », et le dire vaut mieux que d'afficher une croix qui ferait chercher un
 * problème inexistant.
 */
function Row({
  label,
  ok,
  okText,
  koText,
}: {
  label: string;
  ok: boolean | null;
  okText: string;
  koText: string;
}) {
  const mark = ok === null ? "–" : ok ? "✓" : "✗";
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      <dt className="font-medium">{label}</dt>
      <dd className="text-muted">
        <span aria-hidden="true" className="mr-1 font-mono">
          {mark}
        </span>
        {ok === null ? "non vérifié (connexion dédiée absente)" : ok ? okText : koText}
      </dd>
    </div>
  );
}

export default async function AdminMaintenancePage() {
  setRequestLocale(await getLocale());

  const [preview, lastReport, smtp, session, scope] = await Promise.all([
    getMaintenancePreview(),
    getLastMaintenanceReport(),
    verifySmtp(),
    getSession(),
    teamScopeDiagnostics(),
  ]);

  return (
    <div className="max-w-3xl space-y-8">
      <h2 className="mb-2 text-xl font-semibold">Conservation et maintenance</h2>
      <p className="mb-8 text-sm leading-relaxed text-muted">
        Anonymisation des comptes supprimés, purge des données arrivées au terme de leur durée de
        conservation et synchronisation du catalogue de modèles.
      </p>
      <SmtpPanel check={smtp} adminEmail={session?.user.email ?? ""} />

      <section className="nb-card p-5">
        <h3 className="font-semibold">Cloisonnement des statistiques d’équipe</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Les statistiques d’une équipe sont lues par une connexion dédiée, en lecture
          seule, sur laquelle la base applique des politiques par équipe. Le filtre
          applicatif seul ne garantit rien : une jointure oubliée suffit à montrer les
          lignes d’une autre équipe.
        </p>
        <dl className="mt-3 space-y-1.5 text-sm">
          <Row
            label="Connexion dédiée (DATABASE_URL_RLS)"
            ok={scope.configured}
            okText="configurée"
            koText="absente — repli sur la connexion applicative, la garantie n’est pas active"
          />
          <Row
            label="Politiques posées en base"
            ok={scope.policiesInstalled}
            okText={`${scope.protectedTables.length} table(s) : ${scope.protectedTables.join(", ")}`}
            koText="aucune — appliquer migrations/20260902_team_usage_attribution_and_rls.sql"
          />
          <Row
            label="Lecture sans contexte refusée"
            ok={scope.deniesWithoutContext}
            okText="oui — la base refuse, le cloisonnement est réellement opérant"
            koText="non — le rôle utilisé contourne la RLS (superutilisateur ?)"
          />
        </dl>
        {scope.error && (
          <p className="mt-3 font-mono text-xs text-muted">{scope.error}</p>
        )}
      </section>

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

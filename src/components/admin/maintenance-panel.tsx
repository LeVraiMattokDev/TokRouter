"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { runMaintenanceAction, setRetentionMonthsAction } from "@/lib/actions";
import type { MaintenanceReport } from "@/lib/maintenance";

type Retention = {
  conversationMonths: number;
  usageMonths: number;
  technicalMonths: number;
  billingMonths: number;
};

type Preview = {
  pendingAccountAnonymizations: number;
  expiredConversations: number;
  expiredUsageRecords: number;
  expiredSessions: number;
  staleRateLimitCounters: number;
};

const RETENTION_FIELDS: {
  key: keyof Retention;
  label: string;
  help: string;
}[] = [
  {
    key: "conversationMonths",
    label: "Conversations et messages",
    help: "Contenu des échanges du chat, pièces jointes comprises. Une conversation est purgée quand son dernier message dépasse cette durée.",
  },
  {
    key: "usageMonths",
    label: "Journaux d'usage",
    help: "Volumes de tokens et coûts par requête, sans contenu de message. Alimente les statistiques de consommation.",
  },
  {
    key: "technicalMonths",
    label: "Journaux techniques",
    help: "Journal d'audit des droits PinLLM. Les sessions et jetons expirés sont purgés dès leur expiration, indépendamment de cette durée.",
  },
  {
    key: "billingMonths",
    label: "Pièces comptables",
    help: "Grand livre des crédits. Durée longue par obligation de conservation comptable : ne la raccourcissez pas sans avis comptable.",
  },
];

function ReportSummary({ report }: { report: MaintenanceReport }) {
  const rows: [string, string | number][] = [
    ["Comptes anonymisés", report.anonymizedAccounts],
    ["Conversations purgées", report.deletedConversations],
    ["Journaux d'usage purgés", report.deletedUsageRecords],
    ["Écritures comptables purgées", report.deletedCreditTransactions],
    ["Journaux PinLLM purgés", report.deletedPinllmAuditLogs],
    ["Sessions expirées supprimées", report.deletedExpiredSessions],
    ["Jetons expirés supprimés", report.deletedExpiredVerifications],
    ["Compteurs de débit purgés", report.deletedRateLimitCounters],
    ["Modèles synchronisés", report.syncedModels ?? "ignoré"],
    ["Durée", `${report.durationMs} ms`],
  ];

  return (
    <div className="nb-flat p-4">
      <p className="text-sm font-semibold">
        Dernier passage — {new Date(report.ranAt).toLocaleString("fr-CH")}
      </p>
      <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-ink/20 py-1">
            <dt className="text-muted">{label}</dt>
            <dd className="font-mono font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {report.errors.length > 0 && (
        <ul className="notice notice-danger mt-4 block">
          {report.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MaintenancePanel({
  initialRetention,
  preview,
  lastReport,
  cronConfigured,
}: {
  initialRetention: Retention;
  preview: Preview;
  lastReport: MaintenanceReport | null;
  cronConfigured: boolean;
}) {
  const router = useRouter();
  const [retention, setRetention] = useState<Record<keyof Retention, string>>({
    conversationMonths: String(initialRetention.conversationMonths),
    usageMonths: String(initialRetention.usageMonths),
    technicalMonths: String(initialRetention.technicalMonths),
    billingMonths: String(initialRetention.billingMonths),
  });
  const [savingRetention, setSavingRetention] = useState(false);
  const [retentionSaved, setRetentionSaved] = useState(false);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<MaintenanceReport | null>(lastReport);
  const [error, setError] = useState<string | null>(null);

  const pendingTotal =
    preview.pendingAccountAnonymizations +
    preview.expiredConversations +
    preview.expiredUsageRecords +
    preview.expiredSessions +
    preview.staleRateLimitCounters;

  async function saveRetention(event: React.FormEvent) {
    event.preventDefault();
    setSavingRetention(true);
    setRetentionSaved(false);
    setError(null);
    try {
      await setRetentionMonthsAction({
        conversationMonths: Number(retention.conversationMonths),
        usageMonths: Number(retention.usageMonths),
        technicalMonths: Number(retention.technicalMonths),
        billingMonths: Number(retention.billingMonths),
      });
      setRetentionSaved(true);
      router.refresh();
      setTimeout(() => setRetentionSaved(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible");
    } finally {
      setSavingRetention(false);
    }
  }

  async function runNow() {
    setRunning(true);
    setError(null);
    try {
      setReport(await runMaintenanceAction());
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exécution impossible");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-8">
      {!cronConfigured && (
        <p className="notice notice-danger">
          <span>
            <strong>Aucun planificateur configuré.</strong> Sans variable{" "}
            <code>CRON_SECRET</code>, <code>/api/cron/maintenance</code> refuse tous les appels :
            les comptes supprimés ne sont jamais anonymisés et aucune donnée n&apos;est purgée,
            alors que la politique de confidentialité annonce des durées de conservation.
            Voir DEPLOYMENT.md.
          </span>
        </p>
      )}

      {error && <p className="notice notice-danger">{error}</p>}

      <section>
        <h2 className="mb-1 text-lg font-semibold">Durées de conservation</h2>
        <p className="mb-4 text-sm text-muted">
          Ces valeurs pilotent la purge réelle <em>et</em> le texte affiché sur la politique de
          confidentialité : les deux lisent la même source, une durée annoncée ne peut donc plus
          diverger de la purge appliquée.
        </p>
        <form onSubmit={saveRetention} className="nb-card space-y-4 p-5">
          {RETENTION_FIELDS.map((field) => (
            <div key={field.key} className="nb-flat space-y-2 p-4">
              <label htmlFor={`retention-${field.key}`} className="block text-sm font-semibold">
                {field.label}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={`retention-${field.key}`}
                  type="number"
                  min={1}
                  max={600}
                  step={1}
                  required
                  value={retention[field.key]}
                  onChange={(e) =>
                    setRetention((current) => ({ ...current, [field.key]: e.target.value }))
                  }
                  className="nb-input w-28 font-mono"
                />
                <span className="shrink-0 text-xs font-medium text-muted">mois</span>
              </div>
              <p className="text-xs leading-relaxed text-muted">{field.help}</p>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={savingRetention} className="nb-btn bg-blue disabled:opacity-50">
              {savingRetention ? "…" : "Enregistrer les durées"}
            </button>
            {retentionSaved && <span className="nb-tag bg-green text-xs">Enregistré</span>}
          </div>
        </form>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Exécution</h2>
        <p className="mb-4 text-sm text-muted">
          Le planificateur externe reste le déclencheur normal (une fois par jour). Ce bouton sert
          à vérifier le comportement ou à rattraper un planificateur en panne.
        </p>
        <div className="nb-card space-y-4 p-5">
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3 border-b border-ink/20 py-1">
              <dt className="text-muted">Comptes à anonymiser</dt>
              <dd className="font-mono font-medium">{preview.pendingAccountAnonymizations}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-ink/20 py-1">
              <dt className="text-muted">Conversations hors durée</dt>
              <dd className="font-mono font-medium">{preview.expiredConversations}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-ink/20 py-1">
              <dt className="text-muted">Journaux d&apos;usage hors durée</dt>
              <dd className="font-mono font-medium">{preview.expiredUsageRecords}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-ink/20 py-1">
              <dt className="text-muted">Sessions expirées</dt>
              <dd className="font-mono font-medium">{preview.expiredSessions}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-ink/20 py-1">
              <dt className="text-muted">Compteurs de débit obsolètes</dt>
              <dd className="font-mono font-medium">{preview.staleRateLimitCounters}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={runNow}
              disabled={running}
              className="nb-btn bg-blue disabled:opacity-50"
            >
              {running ? "Exécution…" : "Lancer maintenant"}
            </button>
            <span className="text-xs text-muted">
              {pendingTotal === 0
                ? "Rien à purger pour le moment ; la synchronisation du catalogue sera tout de même exécutée."
                : `${pendingTotal} élément(s) concerné(s). La suppression est définitive.`}
            </span>
          </div>
        </div>
      </section>

      {report && (
        <section>
          <h2 className="mb-4 text-lg font-semibold">Compte rendu</h2>
          <ReportSummary report={report} />
        </section>
      )}
    </div>
  );
}

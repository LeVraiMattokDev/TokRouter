"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  adminAdjustTeamCreditsAction,
  adminSetTeamPlanAction,
  adminSetTeamStatusAction,
} from "@/lib/team-actions";

type TeamRow = {
  id: string;
  name: string;
  ownerEmail: string;
  planId: string | null;
  planName: string | null;
  status: string;
  active: boolean;
  seats: number;
  memberCount: number;
  balance: string;
  createdAt: string;
};

const STATUSES = ["active", "trialing", "past_due", "canceled", "inactive"] as const;

export function AdminTeamsManager({
  teams,
  teamPlans,
}: {
  teams: TeamRow[];
  teamPlans: { id: string; name: string }[];
}) {
  if (teams.length === 0) {
    return (
      <div className="nb-card p-6 text-sm text-muted">
        Aucune équipe pour l’instant.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {teams.map((team) => (
        <AdminTeamCard key={team.id} team={team} teamPlans={teamPlans} />
      ))}
    </div>
  );
}

function AdminTeamCard({
  team,
  teamPlans,
}: {
  team: TeamRow;
  teamPlans: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Opération impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="nb-card space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{team.name}</h3>
          <p className="mt-0.5 text-xs text-muted">
            {team.ownerEmail} · {team.memberCount} membre
            {team.memberCount > 1 ? "s" : ""} · {team.seats} siège
            {team.seats > 1 ? "s" : ""} · créée le {team.createdAt}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-[0.08em] text-muted">Cagnotte</p>
          <p className="font-mono text-lg font-medium text-accent">{team.balance}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Offre
          <select
            value={team.planId ?? ""}
            disabled={busy}
            onChange={(e) =>
              void run(() => adminSetTeamPlanAction(team.id, e.target.value || null))
            }
            className="nb-input mt-1 w-full text-sm"
          >
            <option value="">— aucune —</option>
            {teamPlans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
          {teamPlans.length === 0 && (
            <span className="mt-1 block text-xs text-muted">
              Créez d’abord une offre de type « Équipe » dans Plans.
            </span>
          )}
        </label>

        <label className="text-sm font-medium">
          Statut
          <select
            value={team.status}
            disabled={busy}
            onChange={(e) => void run(() => adminSetTeamStatusAction(team.id, e.target.value))}
            className="nb-input mt-1 w-full text-sm"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-muted">
            {team.active
              ? "L’équipe peut consommer."
              : "L’équipe ne peut pas consommer sa cagnotte."}
          </span>
        </label>
      </div>

      <div className="border-t border-ink/20 pt-4">
        <p className="text-sm font-medium">Ajuster la cagnotte</p>
        <p className="mt-0.5 text-xs text-muted">
          Un montant négatif retire des crédits. L’écriture est tracée.
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="10"
            inputMode="decimal"
            aria-label="Montant en crédits"
            className="nb-input w-28 text-right font-mono text-sm"
          />
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motif (optionnel)"
            aria-label="Motif de l’ajustement"
            className="nb-input min-w-0 flex-1 text-sm"
          />
          <button
            type="button"
            disabled={busy || amount.trim() === ""}
            onClick={() =>
              void run(async () => {
                await adminAdjustTeamCreditsAction({
                  teamId: team.id,
                  amount: Number(amount),
                  description: reason,
                });
                setAmount("");
                setReason("");
              })
            }
            className="nb-btn bg-blue disabled:opacity-50"
          >
            Appliquer
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-red">
          {error}
        </p>
      )}
    </section>
  );
}

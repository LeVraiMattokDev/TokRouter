"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reviewTeamApplicationAction } from "@/lib/team-actions";

export type ApplicationRow = {
  id: string;
  companyName: string;
  companySize: string | null;
  requestedSeats: number | null;
  website: string | null;
  contactName: string | null;
  useCase: string;
  applicantName: string;
  applicantEmail: string;
  status: "pending" | "approved" | "rejected";
  reviewNote: string | null;
  createdAt: string;
};

export function TeamApplicationsManager({
  applications,
  teamPlans,
}: {
  applications: ApplicationRow[];
  teamPlans: { id: string; name: string }[];
}) {
  const pending = applications.filter((a) => a.status === "pending");
  const decided = applications.filter((a) => a.status !== "pending");

  return (
    <div className="space-y-4">
      {pending.length === 0 ? (
        <div className="nb-card p-5 text-sm text-muted">
          Aucune demande en attente.
        </div>
      ) : (
        pending.map((a) => <PendingCard key={a.id} application={a} teamPlans={teamPlans} />)
      )}

      {decided.length > 0 && (
        <details className="nb-card p-5">
          <summary className="cursor-pointer text-sm font-medium">
            Demandes traitées ({decided.length})
          </summary>
          <ul className="mt-3 divide-y divide-ink/15">
            {decided.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="font-medium">{a.companyName}</span>
                <span
                  className={`nb-tag text-xs ${a.status === "approved" ? "bg-green" : ""}`}
                >
                  {a.status === "approved" ? "Acceptée" : "Refusée"}
                </span>
                <span className="text-xs text-muted">{a.applicantEmail}</span>
                <span className="ml-auto text-xs text-muted">{a.createdAt}</span>
                {a.reviewNote && (
                  <p className="w-full text-xs text-muted">{a.reviewNote}</p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function PendingCard({
  application,
  teamPlans,
}: {
  application: ApplicationRow;
  teamPlans: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  // L'offre est choisie au moment d'accepter : la facturation est ainsi en
  // place dès l'ouverture, le propriétaire n'a plus qu'à payer.
  const [planId, setPlanId] = useState(teamPlans[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approved" | "rejected") {
    setBusy(true);
    setError(null);
    try {
      await reviewTeamApplicationAction(
        application.id,
        decision,
        note,
        decision === "approved" ? planId || null : null,
      );
      router.refresh();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setError(
        code === "APPLICANT_ALREADY_IN_A_TEAM"
          ? "Le candidat a rejoint une autre équipe entre-temps."
          : code === "ALREADY_REVIEWED"
            ? "Cette demande a déjà été traitée."
            : "L’opération a échoué. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="nb-card space-y-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{application.companyName}</h3>
          <p className="mt-0.5 text-xs text-muted">
            {application.applicantName} · {application.applicantEmail}
            {application.companySize ? ` · ${application.companySize}` : ""}
          </p>
        </div>
        <span className="text-xs text-muted">{application.createdAt}</span>
      </div>

      <p className="whitespace-pre-line text-sm leading-relaxed">{application.useCase}</p>

      {(application.website || application.requestedSeats !== null) && (
        <p className="flex flex-wrap items-center gap-3 text-xs text-muted">
          {application.website && (
            <a
              href={application.website}
              target="_blank"
              rel="noreferrer noopener"
              className="text-link"
            >
              {application.website}
            </a>
          )}
          {application.requestedSeats !== null && (
            <span>
              {application.requestedSeats} siège
              {application.requestedSeats > 1 ? "s" : ""} demandé
              {application.requestedSeats > 1 ? "s" : ""}
            </span>
          )}
        </p>
      )}

      <label className="block text-sm font-medium">
        Offre rattachée à l’ouverture
        <select
          value={planId}
          onChange={(e) => setPlanId(e.target.value)}
          className="nb-input mt-1 w-full"
        >
          {/* Sans offre l’équipe existe mais reste inactive : légitime si le
              tarif se décide plus tard, à ne pas subir par défaut. */}
          <option value="">Aucune pour l’instant</option>
          {teamPlans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-sm font-medium">
        Motif (montré au candidat en cas de refus)
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={500}
          className="nb-input mt-1 w-full"
        />
      </label>

      {error && (
        <p role="alert" className="text-sm font-medium text-red">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {/* Accepter ouvre l’équipe immédiatement, avec le candidat pour
            propriétaire : c’est l’action principale, elle porte l’accent. */}
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide("approved")}
          className="nb-btn bg-blue disabled:opacity-50"
        >
          Accepter et ouvrir l’équipe
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void decide("rejected")}
          className="nb-btn disabled:opacity-50"
        >
          Refuser
        </button>
      </div>
    </section>
  );
}

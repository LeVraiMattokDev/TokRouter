"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reviewTeamApplicationAction } from "@/lib/team-actions";

export type ApplicationRow = {
  id: string;
  companyName: string;
  companySize: string | null;
  useCase: string;
  applicantName: string;
  applicantEmail: string;
  status: "pending" | "approved" | "rejected";
  reviewNote: string | null;
  createdAt: string;
};

export function TeamApplicationsManager({ applications }: { applications: ApplicationRow[] }) {
  const pending = applications.filter((a) => a.status === "pending");
  const decided = applications.filter((a) => a.status !== "pending");

  return (
    <div className="space-y-4">
      {pending.length === 0 ? (
        <div className="nb-card p-5 text-sm text-muted">
          Aucune demande en attente.
        </div>
      ) : (
        pending.map((a) => <PendingCard key={a.id} application={a} />)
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

function PendingCard({ application }: { application: ApplicationRow }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approved" | "rejected") {
    setBusy(true);
    setError(null);
    try {
      await reviewTeamApplicationAction(application.id, decision, note);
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

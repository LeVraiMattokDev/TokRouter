"use client";

import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { joinTeamAction } from "@/lib/team-actions";

type Labels = {
  codeLabel: string;
  codePlaceholder: string;
  submit: string;
  success: string;
  goToTeam: string;
  errorUnknown: string;
  errorUsed: string;
  errorRevoked: string;
  errorExpired: string;
  errorAlreadyInATeam: string;
  errorTeamFull: string;
  errorGeneric: string;
};

export function JoinTeamForm({
  initialCode,
  labels,
}: {
  initialCode: string;
  labels: Labels;
}) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<string | null>(null);

  /**
   * Chaque motif de refus a son message. « Invitation invalide » pour les six
   * cas est inexploitable : une invitation expirée se redemande, une
   * invitation déjà utilisée signale peut-être un lien partagé trop largement,
   * et « vous êtes déjà dans une équipe » appelle une action complètement
   * différente.
   */
  const messageFor = (reason: string) =>
    ({
      unknown: labels.errorUnknown,
      used: labels.errorUsed,
      revoked: labels.errorRevoked,
      expired: labels.errorExpired,
      already_in_a_team: labels.errorAlreadyInATeam,
      team_full: labels.errorTeamFull,
    })[reason] ?? labels.errorGeneric;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await joinTeamAction(code);
      if (result.ok) {
        setJoined(result.teamName);
        router.refresh();
      } else {
        setError(messageFor(result.reason));
      }
    } catch {
      setError(labels.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  if (joined) {
    return (
      <div className="nb-card space-y-3 p-5">
        <p className="font-medium">
          {labels.success} <strong>{joined}</strong>
        </p>
        <Link href="/teams/manage" className="nb-btn bg-blue inline-flex">
          {labels.goToTeam}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="nb-card space-y-3 p-5">
      <label className="block text-sm font-medium">
        {labels.codeLabel}
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={labels.codePlaceholder}
          required
          autoComplete="off"
          className="nb-input mt-1 w-full font-mono text-sm"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-red">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className="nb-btn bg-blue disabled:opacity-50">
        {busy ? "…" : labels.submit}
      </button>
    </form>
  );
}

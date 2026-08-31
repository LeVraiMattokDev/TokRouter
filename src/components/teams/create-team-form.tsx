"use client";

import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { createTeamAction } from "@/lib/team-actions";

type Labels = {
  heading: string;
  hint: string;
  nameLabel: string;
  namePlaceholder: string;
  submit: string;
  joinHeading: string;
  joinHint: string;
  joinLink: string;
  errorGeneric: string;
  errorNameRequired: string;
  errorAlreadyInATeam: string;
};

export function CreateTeamForm({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createTeamAction(name);
      router.refresh();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setError(
        code === "NAME_REQUIRED"
          ? labels.errorNameRequired
          : code === "ALREADY_IN_A_TEAM"
            ? labels.errorAlreadyInATeam
            : labels.errorGeneric,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <form onSubmit={submit} className="nb-card space-y-3 p-5">
        <div>
          <h2 className="font-semibold">{labels.heading}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{labels.hint}</p>
        </div>
        <label className="block text-sm font-medium">
          {labels.nameLabel}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={labels.namePlaceholder}
            maxLength={60}
            required
            className="nb-input mt-1 w-full"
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

      <div className="nb-card space-y-3 p-5">
        <div>
          <h2 className="font-semibold">{labels.joinHeading}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{labels.joinHint}</p>
        </div>
        <Link href="/teams/join" className="nb-btn inline-flex">
          {labels.joinLink}
        </Link>
      </div>
    </div>
  );
}

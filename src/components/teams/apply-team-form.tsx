"use client";

import { useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { applyForTeamAction } from "@/lib/team-actions";

type Labels = Record<string, string>;

export type ApplicationState = {
  status: "pending" | "approved" | "rejected";
  companyName: string;
  reviewNote: string | null;
  createdAt: string;
} | null;

export function ApplyTeamForm({
  labels,
  application,
}: {
  labels: Labels;
  application: ApplicationState;
}) {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [website, setWebsite] = useState("");
  const [contactName, setContactName] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [requestedSeats, setRequestedSeats] = useState("");
  const [useCase, setUseCase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const seats = Number.parseInt(requestedSeats, 10);
      await applyForTeamAction({
        companyName,
        companySize,
        useCase,
        contactName,
        website,
        // Un champ vide ne doit pas devenir `NaN` puis `0` : c'est le nombre
        // de sièges qui sera facturé, une valeur fausse coûte de l'argent.
        requestedSeats: Number.isFinite(seats) && seats > 0 ? seats : undefined,
      });
      router.refresh();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setError(
        code === "COMPANY_REQUIRED"
          ? labels.errorCompanyRequired
          : code === "USE_CASE_TOO_SHORT"
            ? labels.errorUseCaseTooShort
            : code === "APPLICATION_PENDING"
              ? labels.errorAlreadyPending
              : code === "ALREADY_IN_A_TEAM"
                ? labels.errorAlreadyInATeam
                : labels.errorGeneric,
      );
    } finally {
      setBusy(false);
    }
  }

  // Une candidature en attente : on montre son état plutôt qu'un formulaire
  // qui laisserait croire qu'il faut recommencer.
  if (application?.status === "pending") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="nb-card space-y-2 p-5">
          <h2 className="font-semibold">{labels.pendingHeading}</h2>
          <p className="text-sm leading-relaxed text-muted">{labels.pendingHint}</p>
          <p className="text-sm">
            <span className="font-medium">{application.companyName}</span>
            <span className="text-muted"> · {application.createdAt}</span>
          </p>
        </section>
        <JoinCard labels={labels} />
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <form onSubmit={submit} className="nb-card space-y-3 p-5">
        <div>
          <h2 className="font-semibold">{labels.applyHeading}</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{labels.applyHint}</p>
        </div>

        {/* Un refus antérieur reste affiché avec son motif : repostuler sans
            savoir ce qui n'allait pas mènerait au même refus. */}
        {application?.status === "rejected" && (
          <div className="nb-flat space-y-1 p-3">
            <p className="text-sm font-medium">{labels.rejectedHeading}</p>
            {application.reviewNote && (
              <p className="text-sm text-muted">{application.reviewNote}</p>
            )}
          </div>
        )}

        <label className="block text-sm font-medium">
          {labels.companyLabel}
          <input
            name="companyName"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder={labels.companyPlaceholder}
            maxLength={80}
            required
            className="nb-input mt-1 w-full"
          />
        </label>

        <label className="block text-sm font-medium">
          {labels.websiteLabel}
          <input
            name="website"
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder={labels.websitePlaceholder}
            maxLength={200}
            className="nb-input mt-1 w-full"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {labels.contactLabel}
            <input
              name="contactName"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder={labels.contactPlaceholder}
              maxLength={80}
              className="nb-input mt-1 w-full"
            />
          </label>

          <label className="block text-sm font-medium">
            {labels.sizeLabel}
            <input
              name="companySize"
              value={companySize}
              onChange={(e) => setCompanySize(e.target.value)}
              placeholder={labels.sizePlaceholder}
              maxLength={40}
              className="nb-input mt-1 w-full"
            />
          </label>
        </div>

        <label className="block text-sm font-medium">
          {labels.seatsLabel}
          <input
            name="requestedSeats"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            value={requestedSeats}
            onChange={(e) => setRequestedSeats(e.target.value)}
            placeholder={labels.seatsPlaceholder}
            className="nb-input mt-1 w-full"
          />
          <span className="mt-1 block text-xs font-normal text-muted">
            {labels.seatsHint}
          </span>
        </label>

        <label className="block text-sm font-medium">
          {labels.useCaseLabel}
          <textarea
            name="useCase"
            value={useCase}
            onChange={(e) => setUseCase(e.target.value)}
            placeholder={labels.useCasePlaceholder}
            rows={4}
            maxLength={1000}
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
          {busy ? "…" : labels.applySubmit}
        </button>
      </form>

      <JoinCard labels={labels} />
    </div>
  );
}

function JoinCard({ labels }: { labels: Labels }) {
  return (
    <div className="nb-card space-y-3 p-5">
      <div>
        <h2 className="font-semibold">{labels.joinHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.joinHint}</p>
      </div>
      <Link href="/teams/join" className="nb-btn inline-flex">
        {labels.joinLink}
      </Link>
    </div>
  );
}

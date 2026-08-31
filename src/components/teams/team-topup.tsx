"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Labels = Record<string, string>;

/**
 * Recharge de la cagnotte d'équipe.
 *
 * Réservée à qui gère la facturation : recharger engage un moyen de paiement,
 * et le laisser à un membre reviendrait à le laisser dépenser l'argent de
 * quelqu'un d'autre. Le serveur revérifie le rôle — ce composant n'est qu'un
 * confort d'affichage.
 */
export function TeamTopUp({
  labels,
  centsPerCredit,
  minEuros,
  maxEuros,
  success,
}: {
  labels: Labels;
  centsPerCredit: number;
  minEuros: number;
  maxEuros: number;
  success?: boolean;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(String(minEuros));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const euros = Number(amount);
  const valid = Number.isFinite(euros) && euros >= minEuros && euros <= maxEuros;
  const credits = valid ? (euros * 100) / centsPerCredit : 0;

  async function buy() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/team-topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountEuros: euros }),
      });
      const data = (await res.json()) as { url?: string | null; error?: string };
      if (!res.ok) {
        setError(data.error ?? labels.genericError);
        return;
      }
      // En mode développement il n'y a pas d'URL : la cagnotte est créditée
      // directement, il suffit de rafraîchir pour voir le nouveau solde.
      if (data.url) window.location.href = data.url;
      else router.refresh();
    } catch {
      setError(labels.connectionError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="nb-card space-y-3 p-5">
      <div>
        <h2 className="font-semibold">{labels.topupHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.topupHint}</p>
      </div>

      {success && (
        <p role="status" className="text-sm font-medium">
          {labels.topupSuccess}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm font-medium">
          {labels.topupAmount}
          <div className="mt-1 flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min={minEuros}
              max={maxEuros}
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="nb-input w-32"
            />
            <span className="text-sm text-muted">€</span>
          </div>
          <span className="mt-1 block text-xs font-normal text-muted">
            {labels.topupRange}
          </span>
        </label>

        <p className="text-sm">
          <span className="text-muted">{labels.topupYouGet} </span>
          <span className="font-mono font-medium">{credits.toFixed(2)}</span>
        </p>

        <button
          type="button"
          disabled={busy || !valid}
          onClick={() => void buy()}
          className="nb-btn bg-blue disabled:opacity-50"
        >
          {busy ? "…" : labels.topupSubmit}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-red">
          {error}
        </p>
      )}
    </section>
  );
}

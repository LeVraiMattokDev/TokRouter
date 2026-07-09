"use client";

import { useState } from "react";

type Labels = {
  amountLabel: string;
  youGet: string;
  buy: string;
  topupSuccess: string;
};

export function BuyCredits({
  centsPerCredit,
  success,
  labels,
}: {
  centsPerCredit: number;
  success?: boolean;
  labels: Labels;
}) {
  const [amount, setAmount] = useState("10");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const euros = Number(amount);
  const credits =
    Number.isFinite(euros) && euros > 0
      ? (euros * 100) / centsPerCredit
      : 0;
  const amountError =
    amount !== "" && (!Number.isFinite(euros) || euros < 5 || euros > 500)
      ? "Entre 5 € et 500 €"
      : null;

  async function buy(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountEuros: euros }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error ?? "Erreur");
    } catch {
      setError("Erreur de connexion");
    }
    setLoading(false);
  }

  return (
    <form onSubmit={buy} className="space-y-3">
      {success && (
        <p className="nb-tag bg-green inline-block text-sm">
          {labels.topupSuccess}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-bold uppercase mb-1">
            {labels.amountLabel}
          </label>
          <input
            type="number"
            min="5"
            max="500"
            step="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`nb-input w-32 ${amountError ? "border-red bg-pink/20" : ""}`}
          />
          {amountError && (
            <p className="text-xs font-bold text-red mt-1">{amountError}</p>
          )}
        </div>
        <p className="text-sm font-medium pb-2.5">
          → {labels.youGet.replace("{credits}", credits.toFixed(2))}
        </p>
        <button
          disabled={loading || !(euros >= 5)}
          className="nb-btn disabled:opacity-50"
        >
          {loading ? "…" : labels.buy}
        </button>
      </div>
      {error && <p className="text-sm font-bold text-red">{error}</p>}
    </form>
  );
}

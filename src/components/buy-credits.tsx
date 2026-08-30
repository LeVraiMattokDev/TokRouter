"use client";

import { useState } from "react";

type Labels = {
  amountLabel: string;
  amountRange: string;
  youGet: string;
  buy: string;
  topupSuccess: string;
  genericError: string;
  connectionError: string;
};

export function BuyCredits({
  centsPerCredit,
  minEuros,
  maxEuros,
  success,
  labels,
}: {
  centsPerCredit: number;
  minEuros: number;
  maxEuros: number;
  success?: boolean;
  labels: Labels;
}) {
  const [amount, setAmount] = useState(String(minEuros));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const euros = Number(amount);
  const credits =
    Number.isFinite(euros) && euros > 0
      ? (euros * 100) / centsPerCredit
      : 0;
  const amountError =
    amount !== "" && (!Number.isFinite(euros) || euros < minEuros || euros > maxEuros)
      ? labels.amountRange.replace("{min}", String(minEuros)).replace("{max}", String(maxEuros))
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
      setError(data.error ?? labels.genericError);
    } catch {
      setError(labels.connectionError);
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
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.amountLabel}
          </label>
          <input
            type="number"
            min={minEuros}
            max={maxEuros}
            step="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`nb-input w-32 ${amountError ? "border-red bg-pink/20" : ""}`}
          />
          {amountError && (
            <p className="text-xs font-medium text-red mt-1">{amountError}</p>
          )}
        </div>
        <p className="text-sm font-medium pb-2.5">
          → {labels.youGet.replace("{credits}", credits.toFixed(2))}
        </p>
        <button
          disabled={loading || !(euros >= minEuros && euros <= maxEuros)}
          className="nb-btn disabled:opacity-50"
        >
          {loading ? "…" : labels.buy}
        </button>
      </div>
      {error && <p className="text-sm font-medium text-red">{error}</p>}
    </form>
  );
}

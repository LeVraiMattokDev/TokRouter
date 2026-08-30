"use client";

import { useState } from "react";
import { redeemClaimCodeAction } from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type Labels = {
  codePlaceholder: string;
  claim: string;
  success: string;
  /** Repli quand l'action ne renvoie pas de message : était « Erreur » en dur. */
  genericError: string;
};

export function ClaimCodeForm({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<number | null>(null);

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await redeemClaimCodeAction(code);
      setSuccess(result.credits);
      setCode("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message || labels.genericError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={claim} className="flex flex-wrap items-start gap-3">
      <div>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={labels.codePlaceholder}
          className="nb-input w-56 font-mono uppercase"
        />
        {error && <p className="text-xs font-medium text-red mt-1">{error}</p>}
        {success !== null && (
          <p className="text-xs font-medium mt-1">
            ✓ {labels.success.replace("{credits}", success.toFixed(2))}
          </p>
        )}
      </div>
      <button
        disabled={busy || !code.trim()}
        className="nb-btn bg-green disabled:opacity-50"
      >
        {busy ? "…" : labels.claim}
      </button>
    </form>
  );
}

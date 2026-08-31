"use client";

import { useState } from "react";
import { deleteOwnAccountAction } from "@/lib/actions";

export function DeleteAccountButton({
  labels,
}: {
  labels: {
    deleteAccount: string;
    deleteAccountConfirm: string;
    deleteAccountExplain: string;
    deleteAccountDone: string;
    deleteAccountBack: string;
    genericError: string;
  };
}) {
  const [step, setStep] = useState<"idle" | "confirm" | "loading" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setStep("loading");
    setError(null);
    try {
      await deleteOwnAccountAction();
      setStep("done");
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : labels.genericError);
      setStep("idle");
    }
  }

  if (step === "done") {
    return <p className="text-sm font-medium">{labels.deleteAccountDone}</p>;
  }

  if (step === "confirm" || step === "loading") {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted">{labels.deleteAccountExplain}</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={remove}
            disabled={step === "loading"}
            className="nb-btn bg-pink text-sm disabled:opacity-50"
          >
            {step === "loading" ? "…" : labels.deleteAccountConfirm}
          </button>
          <button
            onClick={() => setStep("idle")}
            disabled={step === "loading"}
            className="nb-btn text-sm"
          >
            ← {labels.deleteAccountBack}
          </button>
        </div>
        {error && <p className="text-xs font-medium text-red">{error}</p>}
      </div>
    );
  }

  return (
    <button onClick={() => setStep("confirm")} className="nb-btn bg-pink text-sm">
      {labels.deleteAccount}
    </button>
  );
}

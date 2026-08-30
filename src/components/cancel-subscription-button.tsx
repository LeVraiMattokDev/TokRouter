"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";

export function CancelSubscriptionButton({
  labels,
}: {
  labels: {
    cancelSubscription: string;
    cancelSubscriptionConfirm: string;
    cancelSubscriptionExplain: string;
    back: string;
    genericError: string;
    networkError: string;
  };
}) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "confirm" | "loading">("idle");
  // Les échecs passaient par `alert()` avec un texte français en dur : la page
  // se bloquait et le site anglais affichait « Erreur de connexion ».
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setStep("loading");
    setError(null);
    try {
      const res = await fetch("/api/stripe/cancel-subscription", {
        method: "POST",
      });
      const data = await res.json();
      if (data.ok) {
        router.refresh();
        return;
      }
      setError(data.error ?? labels.genericError);
    } catch {
      setError(labels.networkError);
    }
    setStep("idle");
  }

  if (step === "confirm") {
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted">
          {labels.cancelSubscriptionExplain}
        </p>
        <div className="flex gap-2">
          <button onClick={cancel} className="nb-btn bg-pink text-sm">
            {labels.cancelSubscriptionConfirm}
          </button>
          <button
            onClick={() => setStep("idle")}
            className="nb-btn text-sm"
          >
            ← {labels.back}
          </button>
        </div>
        {error && <p role="alert" className="text-sm font-medium text-red">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        onClick={() => setStep("confirm")}
        disabled={step === "loading"}
        className="nb-btn bg-pink disabled:opacity-50 text-sm"
      >
        {step === "loading" ? "…" : labels.cancelSubscription}
      </button>
      {error && <p role="alert" className="text-sm font-medium text-red">{error}</p>}
    </div>
  );
}

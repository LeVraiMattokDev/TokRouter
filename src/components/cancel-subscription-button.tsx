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
  };
}) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "confirm" | "loading">("idle");

  async function cancel() {
    setStep("loading");
    try {
      const res = await fetch("/api/stripe/cancel-subscription", {
        method: "POST",
      });
      const data = await res.json();
      if (data.ok) {
        router.refresh();
      } else {
        alert(data.error ?? "Erreur");
        setStep("idle");
      }
    } catch {
      alert("Erreur de connexion");
      setStep("idle");
    }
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
            ← Retour
          </button>
        </div>
      </div>
    );
  }

  return (
    <button
      onClick={() => setStep("confirm")}
      disabled={step === "loading"}
      className="nb-btn bg-pink disabled:opacity-50 text-sm"
    >
      {step === "loading" ? "…" : labels.cancelSubscription}
    </button>
  );
}

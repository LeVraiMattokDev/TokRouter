"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";

type Variant = "subscribe" | "upgrade" | "downgrade";

/**
 * Les messages d'échec arrivent en props : ils étaient écrits en français en
 * dur et s'affichaient tels quels sur le site anglais. L'ancien
 * `changePlan` passait par `alert()`, qui bloque la page et ignore le
 * système de design — les deux chemins partagent désormais le même bandeau
 * d'erreur en ligne.
 */
export function SubscribeButton({
  planId,
  label,
  variant,
  genericErrorLabel,
  networkErrorLabel,
}: {
  planId: string;
  label: string;
  variant: Variant;
  genericErrorLabel: string;
  networkErrorLabel: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function subscribe() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.error ?? genericErrorLabel);
    } catch {
      setError(networkErrorLabel);
    }
    setLoading(false);
  }

  async function changePlan() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/change-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (data.ok) {
        if (data.url) window.location.href = data.url;
        else router.refresh();
        return;
      }
      setError(data.error ?? genericErrorLabel);
    } catch {
      setError(networkErrorLabel);
    }
    setLoading(false);
  }

  const handleClick = variant === "subscribe" ? subscribe : changePlan;

  const colorClass =
    variant === "subscribe"
      ? "bg-blue"
      : variant === "upgrade"
        ? "bg-green"
        : "bg-pink";

  return (
    <div className="mt-6">
      <button
        onClick={handleClick}
        disabled={loading}
        className={`nb-btn ${colorClass} disabled:opacity-50`}
      >
        {loading ? "…" : label}
      </button>
      {error && <p role="alert" className="text-sm font-medium text-red mt-2">{error}</p>}
    </div>
  );
}

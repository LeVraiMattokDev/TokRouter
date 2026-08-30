"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";

type Variant = "subscribe" | "upgrade" | "downgrade";

export function SubscribeButton({
  planId,
  label,
  variant,
}: {
  planId: string;
  label: string;
  variant: Variant;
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
      setError(data.error ?? "Erreur");
    } catch {
      setError("Erreur de connexion");
    }
    setLoading(false);
  }

  async function changePlan() {
    setLoading(true);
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
      } else {
        alert(data.error ?? "Erreur");
      }
    } catch {
      alert("Erreur de connexion");
    } finally {
      setLoading(false);
    }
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
      {error && <p className="text-sm font-medium text-red mt-2">{error}</p>}
    </div>
  );
}

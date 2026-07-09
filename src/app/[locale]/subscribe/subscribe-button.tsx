"use client";

import { useState } from "react";

export function SubscribeButton({
  planId,
  label,
}: {
  planId: string;
  label: string;
}) {
  const [loading, setLoading] = useState(false);

  async function subscribe() {
    setLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setLoading(false);
    } catch {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={subscribe}
      disabled={loading}
      className="nb-btn bg-blue mt-6 disabled:opacity-50"
    >
      {loading ? "…" : label}
    </button>
  );
}

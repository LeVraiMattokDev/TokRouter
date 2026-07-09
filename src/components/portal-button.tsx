"use client";

import { useState } from "react";

export function PortalButton({ label }: { label: string }) {
  const [loading, setLoading] = useState(false);

  return (
    <button
      onClick={async () => {
        setLoading(true);
        try {
          const res = await fetch("/api/stripe/portal", { method: "POST" });
          const data = await res.json();
          if (data.url) window.location.href = data.url;
          else setLoading(false);
        } catch {
          setLoading(false);
        }
      }}
      disabled={loading}
      className="nb-btn disabled:opacity-50"
    >
      {loading ? "…" : label}
    </button>
  );
}

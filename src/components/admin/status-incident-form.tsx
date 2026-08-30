"use client";

import { useState } from "react";
import { setStatusIncidentAction } from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

export function StatusIncidentForm({
  initialMessage,
  labels,
}: {
  initialMessage: string;
  labels: { label: string; help: string; placeholder: string; clear: string; save: string; saved: string };
}) {
  const router = useRouter();
  const [message, setMessage] = useState(initialMessage);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(value: string) {
    setBusy(true);
    setSaved(false);
    try {
      await setStatusIncidentAction(value);
      setMessage(value);
      setSaved(true);
      router.refresh();
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(message);
      }}
      className="nb-flat p-4 space-y-3"
    >
      <label className="block text-sm font-semibold">{labels.label}</label>
      <textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={labels.placeholder}
        maxLength={500}
        className="nb-input w-full min-h-20 resize-y"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={busy} className="nb-btn bg-green disabled:opacity-50">
          {busy ? "…" : labels.save}
        </button>
        {message && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void save("")}
            className="nb-btn bg-pink disabled:opacity-50"
          >
            {labels.clear}
          </button>
        )}
        {saved && <span className="nb-tag bg-green text-xs animate-pulse">✓</span>}
      </div>
      <p className="text-xs text-muted font-medium leading-relaxed">{labels.help}</p>
    </form>
  );
}

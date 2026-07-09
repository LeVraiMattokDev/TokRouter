"use client";

import { useMemo, useState } from "react";
import { setModelEnabledAction, syncModelsAction } from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type ModelRow = {
  id: string;
  name: string;
  contextLength: number | null;
  promptPrice: string | null;
  completionPrice: string | null;
  enabled: boolean;
};

function perMillion(price: string | null) {
  if (!price) return "—";
  return `$${(Number(price) * 1_000_000).toFixed(2)}/M`;
}

export function ModelsManager({
  models,
  labels,
}: {
  models: ModelRow[];
  labels: { syncModels: string; enabled: string };
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [onlyEnabled, setOnlyEnabled] = useState(false);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return models
      .filter((m) => !onlyEnabled || m.enabled)
      .filter(
        (m) =>
          !q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q),
      )
      .slice(0, 200);
  }, [models, query, onlyEnabled]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un modèle…"
          className="nb-input flex-1 min-w-48"
        />
        <label className="flex items-center gap-2 text-sm font-bold">
          <input
            type="checkbox"
            checked={onlyEnabled}
            onChange={(e) => setOnlyEnabled(e.target.checked)}
            className="nb-check"
          />
          {labels.enabled}
        </label>
        <button
          disabled={syncing}
          onClick={async () => {
            setSyncing(true);
            try {
              await syncModelsAction();
              router.refresh();
            } finally {
              setSyncing(false);
            }
          }}
          className="nb-btn bg-green disabled:opacity-50"
        >
          {syncing ? "…" : labels.syncModels}
        </button>
      </div>

      <div className="nb-card p-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="py-2 font-black">{labels.enabled}</th>
              <th className="py-2 font-black">Modèle</th>
              <th className="py-2 text-right font-black">Contexte</th>
              <th className="py-2 text-right font-black">Prompt</th>
              <th className="py-2 text-right font-black">Completion</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => (
              <tr key={m.id} className="border-b border-ink/20">
                <td className="py-2">
                  <input
                    type="checkbox"
                    defaultChecked={m.enabled}
                    className="nb-check"
                    onChange={async (e) => {
                      await setModelEnabledAction(m.id, e.target.checked);
                      router.refresh();
                    }}
                  />
                </td>
                <td className="py-2">
                  <p className="font-bold">{m.name}</p>
                  <p className="text-xs text-muted font-mono">{m.id}</p>
                </td>
                <td className="py-2 text-right">
                  {m.contextLength?.toLocaleString() ?? "—"}
                </td>
                <td className="py-2 text-right">{perMillion(m.promptPrice)}</td>
                <td className="py-2 text-right">
                  {perMillion(m.completionPrice)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

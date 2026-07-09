"use client";

import { useMemo, useState } from "react";
import {
  setModelEnabledAction,
  syncModelsAction,
  updateModelBillingAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type ModelRow = {
  id: string;
  name: string;
  displayName: string | null;
  contextLength: number | null;
  promptPrice: string | null;
  completionPrice: string | null;
  promptCreditPrice: string | null;
  completionCreditPrice: string | null;
  chatBaseCredits: string | null;
  enabled: boolean;
  requests: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: string;
  creditsCharged: string;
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
  labels: {
    syncModels: string;
    enabled: string;
    save: string;
    displayName: string;
    modelPricingHelp: string;
  };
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
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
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

      <div className="nb-card p-3 overflow-x-auto sm:p-5">
        <table className="min-w-[1080px] w-full text-sm">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="py-2 font-black">{labels.enabled}</th>
              <th className="py-2 font-black">Modèle</th>
              <th className="py-2 font-black">{labels.displayName}</th>
              <th className="py-2 text-right font-black">Usage 30j</th>
              <th className="py-2 text-right font-black">Prix OpenRouter</th>
              <th className="py-2 font-black">Prix crédits</th>
              <th className="py-2 text-right font-black"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => (
              <ModelTableRow key={m.id} model={m} labels={labels} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted font-medium">{labels.modelPricingHelp}</p>
    </div>
  );
}

function formatNumber(value: number) {
  return value.toLocaleString();
}

function ModelTableRow({
  model: m,
  labels,
}: {
  model: ModelRow;
  labels: {
    save: string;
  };
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [displayName, setDisplayName] = useState(m.displayName ?? "");
  const [promptCreditPrice, setPromptCreditPrice] = useState(
    m.promptCreditPrice ?? "",
  );
  const [completionCreditPrice, setCompletionCreditPrice] = useState(
    m.completionCreditPrice ?? "",
  );
  const [chatBaseCredits, setChatBaseCredits] = useState(m.chatBaseCredits ?? "");

  return (
    <tr className="border-b border-ink/20 align-top">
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
        <p className="font-bold">{m.displayName || m.name}</p>
        <p className="text-xs text-muted font-mono">{m.id}</p>
        {m.contextLength && (
          <p className="text-xs text-muted">
            {formatNumber(m.contextLength)} ctx
          </p>
        )}
      </td>
      <td className="py-2 min-w-56">
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder={m.name}
          className="nb-input w-full"
        />
      </td>
      <td className="py-2 text-right min-w-32">
        <p className="font-bold">{formatNumber(m.requests)} req.</p>
        <p className="text-xs text-muted">
          {formatNumber(m.promptTokens + m.completionTokens)} tokens
        </p>
        <p className="text-xs text-muted">
          ${Number(m.costUsd).toFixed(4)} ·{" "}
          {Number(m.creditsCharged).toFixed(4)} cr.
        </p>
      </td>
      <td className="py-2 text-right min-w-32">
        <p>{perMillion(m.promptPrice)} in</p>
        <p>{perMillion(m.completionPrice)} out</p>
      </td>
      <td className="py-2 min-w-52">
        <div className="grid grid-cols-3 gap-2">
          <input
            value={promptCreditPrice}
            onChange={(e) => setPromptCreditPrice(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="in/M"
            className="nb-input w-20 px-2"
          />
          <input
            value={completionCreditPrice}
            onChange={(e) => setCompletionCreditPrice(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="out/M"
            className="nb-input w-20 px-2"
          />
          <input
            value={chatBaseCredits}
            onChange={(e) => setChatBaseCredits(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="base"
            className="nb-input w-20 px-2"
          />
        </div>
      </td>
      <td className="py-2 text-right">
        <button
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await updateModelBillingAction({
                modelId: m.id,
                displayName,
                promptCreditPrice,
                completionCreditPrice,
                chatBaseCredits,
              });
              router.refresh();
            } finally {
              setSaving(false);
            }
          }}
          className="nb-btn bg-green disabled:opacity-50"
        >
          {saving ? "…" : labels.save}
        </button>
      </td>
    </tr>
  );
}

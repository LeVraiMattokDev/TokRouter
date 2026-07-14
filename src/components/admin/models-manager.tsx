"use client";

import { useMemo, useState } from "react";
import {
  setModelEnabledAction,
  setModelFreeTierAccessAction,
  syncModelsAction,
  updateModelBillingAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type ModelRow = {
  id: string;
  name: string;
  displayName: string | null;
  category: string | null;
  contextLength: number | null;
  promptPrice: string | null;
  completionPrice: string | null;
  promptCreditPrice: string | null;
  completionCreditPrice: string | null;
  chatBaseCredits: string | null;
  enabled: boolean;
  freeTierAccess: boolean;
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

function formatNumber(value: number) {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function ModelsManager({
  models,
  labels,
}: {
  models: ModelRow[];
  labels: {
    syncModels: string;
    enabled: string;
    freeTierAccess: string;
    save: string;
    displayName: string;
    category: string;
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
      {/* Barre de filtres */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un modèle…"
          className="nb-input flex-1 min-w-0"
        />
        <label className="flex items-center gap-2 text-sm font-bold whitespace-nowrap">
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
          className="nb-btn bg-green disabled:opacity-50 whitespace-nowrap"
        >
          {syncing ? "…" : labels.syncModels}
        </button>
      </div>

      {/* Desktop : tableau */}
      <div className="hidden lg:block nb-card p-3 sm:p-5 overflow-x-auto">
        <table className="min-w-[1000px] w-full text-sm">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="py-2 px-3 w-16 font-black text-center">{labels.enabled}</th>
              <th className="py-2 px-3 w-16 font-black text-center">{labels.freeTierAccess}</th>
              <th className="py-2 px-3 font-black">Modèle</th>
              <th className="py-2 px-3 font-black">{labels.displayName}</th>
              <th className="py-2 px-3 font-black">{labels.category}</th>
              <th className="py-2 px-3 text-right font-black">Usage 30j</th>
              <th className="py-2 px-3 text-right font-black">Prix OpenRouter</th>
              <th className="py-2 px-3 font-black">Prix crédits</th>
              <th className="py-2 px-3 text-right font-black"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => (
              <ModelTableRow key={m.id} model={m} labels={labels} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile : cartes */}
      <div className="lg:hidden space-y-3">
        {filtered.map((m) => (
          <ModelCard key={m.id} model={m} labels={labels} />
        ))}
      </div>

      <p className="text-xs text-muted font-medium">{labels.modelPricingHelp}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Ligne tableau (desktop)                                           */
/* ------------------------------------------------------------------ */

function ModelTableRow({
  model: m,
  labels,
}: {
  model: ModelRow;
  labels: { save: string };
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [displayName, setDisplayName] = useState(m.displayName ?? "");
  const [category, setCategory] = useState(m.category ?? "");
  const [promptCreditPrice, setPromptCreditPrice] = useState(
    m.promptCreditPrice ?? "",
  );
  const [completionCreditPrice, setCompletionCreditPrice] = useState(
    m.completionCreditPrice ?? "",
  );
  const [chatBaseCredits, setChatBaseCredits] = useState(m.chatBaseCredits ?? "");

  return (
    <tr className="border-b border-ink/20 align-top hover:bg-paper">
      <td className="py-2 px-3 text-center">
        <input
          type="checkbox"
          defaultChecked={m.enabled}
          className="nb-check mx-auto"
          onChange={async (e) => {
            await setModelEnabledAction(m.id, e.target.checked);
            router.refresh();
          }}
        />
      </td>
      <td className="py-2 px-3 text-center">
        <input
          type="checkbox"
          defaultChecked={m.freeTierAccess}
          className="nb-check mx-auto"
          onChange={async (e) => {
            await setModelFreeTierAccessAction(m.id, e.target.checked);
            router.refresh();
          }}
        />
      </td>
      <td className="py-2 px-3">
        <p className="font-bold">{m.displayName || m.name}</p>
        <p className="text-xs text-muted font-mono break-all">{m.id}</p>
        {m.contextLength && (
          <p className="text-xs text-muted mt-0.5">
            {formatNumber(m.contextLength)} ctx
          </p>
        )}
      </td>
      <td className="py-2 px-3">
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder={m.name}
          className="nb-input w-full min-w-[140px]"
        />
      </td>
      <td className="py-2 px-3">
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Code, Raisonnement…"
          className="nb-input w-full min-w-[130px]"
          maxLength={60}
        />
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <p className="font-bold">{formatNumber(m.requests)} req.</p>
        <p className="text-xs text-muted">
          {formatNumber(m.promptTokens + m.completionTokens)} tokens
        </p>
        <p className="text-xs text-muted">
          ${Number(m.costUsd).toFixed(4)} ·{" "}
          {Number(m.creditsCharged).toFixed(4)} cr.
        </p>
      </td>
      <td className="py-2 px-3 text-right whitespace-nowrap">
        <p>{perMillion(m.promptPrice)} in</p>
        <p>{perMillion(m.completionPrice)} out</p>
      </td>
      <td className="py-2 px-3">
        <div className="flex gap-2">
          <input
            value={promptCreditPrice}
            onChange={(e) => setPromptCreditPrice(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="in/M"
            className="nb-input w-[72px] px-2 text-sm"
          />
          <input
            value={completionCreditPrice}
            onChange={(e) => setCompletionCreditPrice(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="out/M"
            className="nb-input w-[72px] px-2 text-sm"
          />
          <input
            value={chatBaseCredits}
            onChange={(e) => setChatBaseCredits(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="base"
            className="nb-input w-[72px] px-2 text-sm"
          />
        </div>
      </td>
      <td className="py-2 px-3 text-right">
        <button
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await updateModelBillingAction({
                modelId: m.id,
                displayName,
                category,
                promptCreditPrice,
                completionCreditPrice,
                chatBaseCredits,
              });
              router.refresh();
            } finally {
              setSaving(false);
            }
          }}
          className="nb-btn bg-green disabled:opacity-50 px-3 py-1.5"
        >
          {saving ? "…" : labels.save}
        </button>
      </td>
    </tr>
  );
}

/* ------------------------------------------------------------------ */
/*  Carte modèle (mobile)                                              */
/* ------------------------------------------------------------------ */

function ModelCard({
  model: m,
  labels,
}: {
  model: ModelRow;
  labels: { save: string; freeTierAccess: string; enabled: string; category: string };
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [displayName, setDisplayName] = useState(m.displayName ?? "");
  const [category, setCategory] = useState(m.category ?? "");
  const [promptCreditPrice, setPromptCreditPrice] = useState(
    m.promptCreditPrice ?? "",
  );
  const [completionCreditPrice, setCompletionCreditPrice] = useState(
    m.completionCreditPrice ?? "",
  );
  const [chatBaseCredits, setChatBaseCredits] = useState(m.chatBaseCredits ?? "");

  return (
    <div className="nb-card p-4 space-y-3">
      {/* En-tête : toggles + nom */}
      <div className="flex items-start gap-4">
        <div className="flex flex-col gap-2 items-center shrink-0 border-r border-ink/20 pr-3">
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-black uppercase text-muted mb-0.5">{labels.enabled}</span>
            <input
              type="checkbox"
              defaultChecked={m.enabled}
              className="nb-check"
              onChange={async (e) => {
                await setModelEnabledAction(m.id, e.target.checked);
                router.refresh();
              }}
            />
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[8px] font-black uppercase text-muted mb-0.5">Gratuit</span>
            <input
              type="checkbox"
              defaultChecked={m.freeTierAccess}
              className="nb-check"
              onChange={async (e) => {
                await setModelFreeTierAccessAction(m.id, e.target.checked);
                router.refresh();
              }}
            />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm">{m.displayName || m.name}</p>
          <p className="text-xs text-muted font-mono break-all">{m.id}</p>
          {m.contextLength && (
            <p className="text-xs text-muted mt-0.5">
              {formatNumber(m.contextLength)} ctx
            </p>
          )}
        </div>
      </div>

      {/* Usage */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <span className="text-muted">Requêtes 30j</span>
          <p className="font-bold">{formatNumber(m.requests)}</p>
        </div>
        <div>
          <span className="text-muted">Tokens</span>
          <p className="font-bold">
            {formatNumber(m.promptTokens + m.completionTokens)}
          </p>
        </div>
        <div>
          <span className="text-muted">Coût USD</span>
          <p className="font-bold">${Number(m.costUsd).toFixed(4)}</p>
        </div>
        <div>
          <span className="text-muted">Crédits</span>
          <p className="font-bold">{Number(m.creditsCharged).toFixed(4)}</p>
        </div>
      </div>

      {/* Prix OpenRouter */}
      <div className="text-xs">
        <span className="text-muted">Prix OpenRouter</span>
        <p className="font-bold">
          {perMillion(m.promptPrice)} in · {perMillion(m.completionPrice)} out
        </p>
      </div>

      {/* Display name */}
      <div>
        <label className="text-xs font-bold text-muted block mb-1">
          Nom affiché
        </label>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder={m.name}
          className="nb-input w-full"
        />
      </div>

      <div>
        <label className="text-xs font-bold text-muted block mb-1">{labels.category}</label>
        <input
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Code, Raisonnement…"
          className="nb-input w-full"
          maxLength={60}
        />
      </div>

      {/* Crédit pricing */}
      <div>
        <label className="text-xs font-bold text-muted block mb-1">
          Prix crédits (in / out / base)
        </label>
        <div className="grid grid-cols-3 gap-2">
          <input
            value={promptCreditPrice}
            onChange={(e) => setPromptCreditPrice(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="in/M"
            className="nb-input px-2 text-sm"
          />
          <input
            value={completionCreditPrice}
            onChange={(e) => setCompletionCreditPrice(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="out/M"
            className="nb-input px-2 text-sm"
          />
          <input
            value={chatBaseCredits}
            onChange={(e) => setChatBaseCredits(e.target.value)}
            type="number"
            min="0"
            step="0.0001"
            placeholder="base"
            className="nb-input px-2 text-sm"
          />
        </div>
      </div>

      {/* Save */}
      <button
        disabled={saving}
        onClick={async () => {
          setSaving(true);
          try {
            await updateModelBillingAction({
              modelId: m.id,
              displayName,
              category,
              promptCreditPrice,
              completionCreditPrice,
              chatBaseCredits,
            });
            router.refresh();
          } finally {
            setSaving(false);
          }
        }}
        className="nb-btn bg-green disabled:opacity-50 w-full"
      >
        {saving ? "…" : labels.save}
      </button>
    </div>
  );
}

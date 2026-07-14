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

type Labels = {
  syncModels: string;
  enabled: string;
  freeTierAccess: string;
  save: string;
  displayName: string;
  category: string;
  modelPricingHelp: string;
};

function perMillion(price: string | null) {
  return price ? `$${(Number(price) * 1_000_000).toFixed(2)}/M` : "—";
}

function formatNumber(value: number) {
  return value.toLocaleString("fr-FR");
}

export function ModelsManager({ models, labels }: { models: ModelRow[]; labels: Labels }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [onlyEnabled, setOnlyEnabled] = useState(false);
  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return models
      .filter((model) => !onlyEnabled || model.enabled)
      .filter((model) => !q || `${model.id} ${model.name} ${model.displayName ?? ""} ${model.category ?? ""}`.toLowerCase().includes(q))
      .slice(0, 200);
  }, [models, query, onlyEnabled]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un modèle…" className="nb-input min-w-0 flex-1" />
        <label className="flex items-center gap-2 text-sm font-bold whitespace-nowrap"><input type="checkbox" checked={onlyEnabled} onChange={(event) => setOnlyEnabled(event.target.checked)} className="nb-check" /> {labels.enabled}</label>
        <button disabled={syncing} onClick={async () => { setSyncing(true); try { await syncModelsAction(); router.refresh(); } finally { setSyncing(false); } }} className="nb-btn bg-green disabled:opacity-50 whitespace-nowrap">{syncing ? "…" : labels.syncModels}</button>
      </div>

      <div className="hidden xl:block nb-card overflow-x-auto p-3 sm:p-5">
        <table className="min-w-[850px] w-full text-sm">
          <thead><tr className="border-b-2 border-ink text-left"><th className="w-16 py-2 px-2 text-center font-black">{labels.enabled}</th><th className="w-16 py-2 px-2 text-center font-black">{labels.freeTierAccess}</th><th className="py-2 px-3 font-black">Modèle</th><th className="py-2 px-3 font-black">{labels.category}</th><th className="py-2 px-3 text-right font-black">Usage 30j</th><th className="py-2 px-3 text-right font-black">Prix</th><th className="py-2 px-3 text-right font-black">Actions</th></tr></thead>
          <tbody>{filtered.map((model) => <ModelTableRow key={model.id} model={model} labels={labels} />)}</tbody>
        </table>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:hidden">{filtered.map((model) => <ModelCard key={model.id} model={model} labels={labels} />)}</div>
      {filtered.length === 0 && <div className="nb-card p-8 text-center font-medium text-muted">Aucun modèle trouvé.</div>}
      <p className="text-xs font-medium text-muted">{labels.modelPricingHelp}</p>
    </div>
  );
}

function ModelTableRow({ model, labels }: { model: ModelRow; labels: Labels }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useModelValues(model);

  async function save() {
    setSaving(true);
    try {
      await updateModelBillingAction({ modelId: model.id, ...values });
      setEditing(false);
      router.refresh();
    } finally { setSaving(false); }
  }

  return <>
    <tr className="border-b border-ink/20 align-top hover:bg-paper">
      <td className="py-3 px-2 text-center"><input type="checkbox" defaultChecked={model.enabled} className="nb-check" onChange={async (event) => { await setModelEnabledAction(model.id, event.target.checked); router.refresh(); }} /></td>
      <td className="py-3 px-2 text-center"><input type="checkbox" defaultChecked={model.freeTierAccess} className="nb-check" onChange={async (event) => { await setModelFreeTierAccessAction(model.id, event.target.checked); router.refresh(); }} /></td>
      <td className="py-3 px-3"><p className="font-bold">{model.displayName || model.name}</p><p className="mt-0.5 max-w-64 truncate font-mono text-xs text-muted" title={model.id}>{model.id}</p>{model.contextLength && <p className="mt-1 text-xs font-medium text-muted">{formatNumber(model.contextLength)} ctx</p>}</td>
      <td className="py-3 px-3"><span className="nb-tag text-xs">{model.category ?? "Non classé"}</span></td>
      <td className="py-3 px-3 text-right"><p className="font-bold">{formatNumber(model.requests)} req.</p><p className="text-xs text-muted">{formatNumber(model.promptTokens + model.completionTokens)} tokens</p><p className="text-xs text-muted">{Number(model.creditsCharged).toFixed(4)} cr.</p></td>
      <td className="py-3 px-3 text-right whitespace-nowrap"><p>{perMillion(model.promptPrice)} in</p><p>{perMillion(model.completionPrice)} out</p></td>
      <td className="py-3 px-3 text-right"><button type="button" onClick={() => setEditing((open) => !open)} className="nb-btn bg-blue px-3 py-1.5 text-xs">{editing ? "Fermer" : "Modifier"}</button></td>
    </tr>
    {editing && <tr className="border-b border-ink/20 bg-paper"><td colSpan={7} className="p-4"><ModelEditor values={values} setValues={setValues} labels={labels} saving={saving} onSave={save} onCancel={() => setEditing(false)} /></td></tr>}
  </>;
}

function ModelCard({ model, labels }: { model: ModelRow; labels: Labels }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useModelValues(model);
  async function save() { setSaving(true); try { await updateModelBillingAction({ modelId: model.id, ...values }); setEditing(false); router.refresh(); } finally { setSaving(false); } }
  return <article className="nb-card p-4">
    <div className="flex gap-3"><div className="flex shrink-0 flex-col gap-2 border-r-2 border-ink pr-3"><label className="text-center text-[10px] font-black"><input type="checkbox" defaultChecked={model.enabled} className="nb-check mx-auto mb-1 block" onChange={async (event) => { await setModelEnabledAction(model.id, event.target.checked); router.refresh(); }} />{labels.enabled}</label><label className="text-center text-[10px] font-black"><input type="checkbox" defaultChecked={model.freeTierAccess} className="nb-check mx-auto mb-1 block" onChange={async (event) => { await setModelFreeTierAccessAction(model.id, event.target.checked); router.refresh(); }} />{labels.freeTierAccess}</label></div><div className="min-w-0 flex-1"><p className="font-bold">{model.displayName || model.name}</p><p className="mt-0.5 truncate font-mono text-xs text-muted">{model.id}</p><div className="mt-2 flex flex-wrap gap-1"><span className="nb-tag text-xs">{model.category ?? "Non classé"}</span>{model.contextLength && <span className="nb-tag bg-paper text-xs">{formatNumber(model.contextLength)} ctx</span>}</div></div></div>
    <div className="mt-4 grid grid-cols-2 gap-3 border-y border-ink/20 py-3 text-xs"><div><span className="text-muted">Usage 30j</span><p className="font-bold">{formatNumber(model.requests)} req.</p><p className="text-muted">{formatNumber(model.promptTokens + model.completionTokens)} tokens</p></div><div><span className="text-muted">Prix fournisseur</span><p className="font-bold">{perMillion(model.promptPrice)} in</p><p>{perMillion(model.completionPrice)} out</p></div></div>
    <button type="button" onClick={() => setEditing((open) => !open)} className="nb-btn bg-blue mt-4 w-full text-sm">{editing ? "Fermer l’édition" : "Modifier ce modèle"}</button>
    {editing && <div className="mt-4 border-t-2 border-ink pt-4"><ModelEditor values={values} setValues={setValues} labels={labels} saving={saving} onSave={save} onCancel={() => setEditing(false)} /></div>}
  </article>;
}

type Values = { displayName: string; category: string; promptCreditPrice: string; completionCreditPrice: string; chatBaseCredits: string };
function useModelValues(model: ModelRow): [Values, React.Dispatch<React.SetStateAction<Values>>] { return useState({ displayName: model.displayName ?? "", category: model.category ?? "", promptCreditPrice: model.promptCreditPrice ?? "", completionCreditPrice: model.completionCreditPrice ?? "", chatBaseCredits: model.chatBaseCredits ?? "" }); }

function ModelEditor({ values, setValues, labels, saving, onSave, onCancel }: { values: Values; setValues: React.Dispatch<React.SetStateAction<Values>>; labels: Labels; saving: boolean; onSave: () => void; onCancel: () => void }) {
  const update = (key: keyof Values, value: string) => setValues((current) => ({ ...current, [key]: value }));
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1.4fr_auto] xl:items-end"><label className="text-xs font-bold">{labels.displayName}<input value={values.displayName} onChange={(event) => update("displayName", event.target.value)} placeholder="Nom public" className="nb-input mt-1 w-full" /></label><label className="text-xs font-bold">{labels.category}<input value={values.category} onChange={(event) => update("category", event.target.value)} placeholder="Code, Raisonnement…" maxLength={60} className="nb-input mt-1 w-full" /></label><div><p className="text-xs font-bold">Prix crédits (in / out / base)</p><div className="mt-1 grid grid-cols-3 gap-2"><input value={values.promptCreditPrice} onChange={(event) => update("promptCreditPrice", event.target.value)} type="number" min="0" step="0.0001" placeholder="in/M" className="nb-input min-w-0 px-2 text-sm" /><input value={values.completionCreditPrice} onChange={(event) => update("completionCreditPrice", event.target.value)} type="number" min="0" step="0.0001" placeholder="out/M" className="nb-input min-w-0 px-2 text-sm" /><input value={values.chatBaseCredits} onChange={(event) => update("chatBaseCredits", event.target.value)} type="number" min="0" step="0.0001" placeholder="base" className="nb-input min-w-0 px-2 text-sm" /></div></div><div className="flex gap-2"><button disabled={saving} type="button" onClick={onSave} className="nb-btn bg-green text-xs">{saving ? "…" : labels.save}</button><button disabled={saving} type="button" onClick={onCancel} className="nb-btn text-xs">Annuler</button></div></div>;
}

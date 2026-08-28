"use client";

import { useMemo, useState } from "react";
import {
  createCustomModelAction,
  deleteCustomModelAction,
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
  apiAlias: string | null;
  category: string | null;
  contextLength: number | null;
  promptPrice: string | null;
  completionPrice: string | null;
  promptCreditPrice: string | null;
  completionCreditPrice: string | null;
  chatBaseCredits: string | null;
  enabled: boolean;
  freeTierAccess: boolean;
  supportsImages: boolean;
  supportsImageOutput: boolean;
  supportsTools: boolean;
  providerId: string | null;
  providerName: string | null;
  requests: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: string;
  creditsCharged: string;
};

type ProviderOption = { id: string; name: string };

type Labels = {
  syncModels: string;
  enabled: string;
  freeTierAccess: string;
  save: string;
  displayName: string;
  category: string;
  modelPricingHelp: string;
  apiAlias: string;
  apiAliasPlaceholder: string;
  apiAliasHelp: string;
  addCustomModel: string;
  customModelId: string;
  customModelIdPlaceholder: string;
  customModelProvider: string;
  customModelPricingRequired: string;
  customModelSupportsImages: string;
  customModelSupportsImageOutput: string;
  customModelSupportsTools: string;
  noCustomProviders: string;
  customModelCreated: string;
  delete: string;
  deleteConfirm: string;
};

function perMillion(price: string | null) {
  return price ? `$${(Number(price) * 1_000_000).toFixed(2)}/M` : "—";
}

function formatNumber(value: number) {
  return value.toLocaleString("fr-FR");
}

export function ModelsManager({ models, providers, labels }: { models: ModelRow[]; providers: ProviderOption[]; labels: Labels }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [onlyEnabled, setOnlyEnabled] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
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
        <button type="button" onClick={() => setShowCreate((open) => !open)} className="nb-btn bg-blue whitespace-nowrap">{showCreate ? "Fermer" : labels.addCustomModel}</button>
      </div>

      {showCreate && (
        <CreateCustomModelForm
          providers={providers}
          labels={labels}
          onCreated={() => { setShowCreate(false); router.refresh(); }}
        />
      )}

      <div className="hidden xl:block nb-card overflow-x-auto p-3 sm:p-5">
        <table className="min-w-[900px] w-full text-sm">
          <thead><tr className="border-b-2 border-ink text-left"><th className="w-16 py-2 px-2 text-center font-black">{labels.enabled}</th><th className="w-16 py-2 px-2 text-center font-black">{labels.freeTierAccess}</th><th className="py-2 px-3 font-black">Modèle</th><th className="py-2 px-3 font-black">{labels.category}</th><th className="py-2 px-3 font-black">Fournisseur</th><th className="py-2 px-3 text-right font-black">Usage 30j</th><th className="py-2 px-3 text-right font-black">Prix</th><th className="py-2 px-3 text-right font-black">Actions</th></tr></thead>
          <tbody>{filtered.map((model) => <ModelTableRow key={model.id} model={model} labels={labels} />)}</tbody>
        </table>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:hidden">{filtered.map((model) => <ModelCard key={model.id} model={model} labels={labels} />)}</div>
      {filtered.length === 0 && <div className="nb-card p-8 text-center font-medium text-muted">Aucun modèle trouvé.</div>}
      <p className="text-xs font-medium text-muted">{labels.modelPricingHelp}</p>
    </div>
  );
}

function ProviderBadge({ providerName }: { providerName: string | null }) {
  return providerName
    ? <span className="nb-tag bg-pink text-xs">{providerName}</span>
    : <span className="nb-tag bg-paper text-xs">OpenRouter</span>;
}

function ModelTableRow({ model, labels }: { model: ModelRow; labels: Labels }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useModelValues(model);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await updateModelBillingAction({ modelId: model.id, ...values });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(labels.deleteConfirm)) return;
    setDeleting(true);
    try {
      await deleteCustomModelAction(model.id);
      router.refresh();
    } finally { setDeleting(false); }
  }

  return <>
    <tr className="border-b border-ink/20 align-top hover:bg-paper">
      <td className="py-3 px-2 text-center"><input type="checkbox" defaultChecked={model.enabled} className="nb-check" onChange={async (event) => { await setModelEnabledAction(model.id, event.target.checked); router.refresh(); }} /></td>
      <td className="py-3 px-2 text-center"><input type="checkbox" defaultChecked={model.freeTierAccess} className="nb-check" onChange={async (event) => { await setModelFreeTierAccessAction(model.id, event.target.checked); router.refresh(); }} /></td>
      <td className="py-3 px-3"><p className="font-bold">{model.displayName || model.name}</p><p className="mt-0.5 max-w-64 truncate font-mono text-xs text-muted" title={model.id}>{model.id}</p>{model.apiAlias && <p className="mt-0.5 max-w-64 truncate font-mono text-xs text-ink" title={model.apiAlias}>↳ {model.apiAlias}</p>}{model.contextLength && <p className="mt-1 text-xs font-medium text-muted">{formatNumber(model.contextLength)} ctx</p>}</td>
      <td className="py-3 px-3"><span className="nb-tag text-xs">{model.category ?? "Non classé"}</span></td>
      <td className="py-3 px-3"><ProviderBadge providerName={model.providerName} /></td>
      <td className="py-3 px-3 text-right"><p className="font-bold">{formatNumber(model.requests)} req.</p><p className="text-xs text-muted">{formatNumber(model.promptTokens + model.completionTokens)} tokens</p><p className="text-xs text-muted">{Number(model.creditsCharged).toFixed(4)} cr.</p></td>
      <td className="py-3 px-3 text-right whitespace-nowrap"><p>{perMillion(model.promptPrice)} in</p><p>{perMillion(model.completionPrice)} out</p></td>
      <td className="py-3 px-3 text-right"><div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing((open) => !open)} className="nb-btn bg-blue px-3 py-1.5 text-xs">{editing ? "Fermer" : "Modifier"}</button>{model.providerId && <button disabled={deleting} type="button" onClick={remove} className="nb-btn bg-red px-3 py-1.5 text-xs disabled:opacity-50">{deleting ? "…" : labels.delete}</button>}</div></td>
    </tr>
    {editing && <tr className="border-b border-ink/20 bg-paper"><td colSpan={8} className="p-4"><ModelEditor values={values} setValues={setValues} labels={labels} saving={saving} error={error} onSave={save} onCancel={() => setEditing(false)} showCapabilityToggles={Boolean(model.providerId)} /></td></tr>}
  </>;
}

function ModelCard({ model, labels }: { model: ModelRow; labels: Labels }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useModelValues(model);
  async function save() {
    setSaving(true);
    setError(null);
    try {
      await updateModelBillingAction({ modelId: model.id, ...values });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSaving(false);
    }
  }
  async function remove() {
    if (!window.confirm(labels.deleteConfirm)) return;
    setDeleting(true);
    try { await deleteCustomModelAction(model.id); router.refresh(); } finally { setDeleting(false); }
  }
  return <article className="nb-card p-4">
    <div className="flex gap-3"><div className="flex shrink-0 flex-col gap-2 border-r-2 border-ink pr-3"><label className="text-center text-[10px] font-black"><input type="checkbox" defaultChecked={model.enabled} className="nb-check mx-auto mb-1 block" onChange={async (event) => { await setModelEnabledAction(model.id, event.target.checked); router.refresh(); }} />{labels.enabled}</label><label className="text-center text-[10px] font-black"><input type="checkbox" defaultChecked={model.freeTierAccess} className="nb-check mx-auto mb-1 block" onChange={async (event) => { await setModelFreeTierAccessAction(model.id, event.target.checked); router.refresh(); }} />{labels.freeTierAccess}</label></div><div className="min-w-0 flex-1"><p className="font-bold">{model.displayName || model.name}</p><p className="mt-0.5 truncate font-mono text-xs text-muted">{model.id}</p>{model.apiAlias && <p className="mt-0.5 truncate font-mono text-xs text-ink">↳ {model.apiAlias}</p>}<div className="mt-2 flex flex-wrap gap-1"><span className="nb-tag text-xs">{model.category ?? "Non classé"}</span><ProviderBadge providerName={model.providerName} />{model.contextLength && <span className="nb-tag bg-paper text-xs">{formatNumber(model.contextLength)} ctx</span>}</div></div></div>
    <div className="mt-4 grid grid-cols-2 gap-3 border-y border-ink/20 py-3 text-xs"><div><span className="text-muted">Usage 30j</span><p className="font-bold">{formatNumber(model.requests)} req.</p><p className="text-muted">{formatNumber(model.promptTokens + model.completionTokens)} tokens</p></div><div><span className="text-muted">Prix fournisseur</span><p className="font-bold">{perMillion(model.promptPrice)} in</p><p>{perMillion(model.completionPrice)} out</p></div></div>
    <div className="mt-4 flex gap-2"><button type="button" onClick={() => setEditing((open) => !open)} className="nb-btn bg-blue flex-1 text-sm">{editing ? "Fermer l’édition" : "Modifier ce modèle"}</button>{model.providerId && <button disabled={deleting} type="button" onClick={remove} className="nb-btn bg-red text-sm disabled:opacity-50">{deleting ? "…" : labels.delete}</button>}</div>
    {editing && <div className="mt-4 border-t-2 border-ink pt-4"><ModelEditor values={values} setValues={setValues} labels={labels} saving={saving} error={error} onSave={save} onCancel={() => setEditing(false)} showCapabilityToggles={Boolean(model.providerId)} /></div>}
  </article>;
}

type Values = {
  displayName: string;
  category: string;
  promptCreditPrice: string;
  completionCreditPrice: string;
  chatBaseCredits: string;
  supportsImages: boolean;
  supportsImageOutput: boolean;
  supportsTools: boolean;
  apiAlias: string;
};
function useModelValues(model: ModelRow): [Values, React.Dispatch<React.SetStateAction<Values>>] {
  return useState({
    displayName: model.displayName ?? "",
    category: model.category ?? "",
    promptCreditPrice: model.promptCreditPrice ?? "",
    completionCreditPrice: model.completionCreditPrice ?? "",
    chatBaseCredits: model.chatBaseCredits ?? "",
    supportsImages: model.supportsImages,
    supportsImageOutput: model.supportsImageOutput,
    supportsTools: model.supportsTools,
    apiAlias: model.apiAlias ?? "",
  });
}

function ModelEditor({
  values,
  setValues,
  labels,
  saving,
  error,
  onSave,
  onCancel,
  showCapabilityToggles,
}: {
  values: Values;
  setValues: React.Dispatch<React.SetStateAction<Values>>;
  labels: Labels;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  onCancel: () => void;
  showCapabilityToggles: boolean;
}) {
  const update = (key: keyof Values, value: string | boolean) => setValues((current) => ({ ...current, [key]: value }));
  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1.4fr_auto_auto_auto] xl:items-end">
      <label className="text-xs font-bold">{labels.displayName}<input value={values.displayName} onChange={(event) => update("displayName", event.target.value)} placeholder="Nom public" className="nb-input mt-1 w-full" /></label>
      <label className="text-xs font-bold">{labels.category}<input value={values.category} onChange={(event) => update("category", event.target.value)} placeholder="Code, Raisonnement…" maxLength={60} className="nb-input mt-1 w-full" /></label>
      <label className="text-xs font-bold" title={labels.apiAliasHelp}>{labels.apiAlias}<input value={values.apiAlias} onChange={(event) => update("apiAlias", event.target.value)} placeholder={labels.apiAliasPlaceholder} className="nb-input mt-1 w-full font-mono" /></label>
      <div><p className="text-xs font-bold">Prix crédits (in / out / base)</p><div className="mt-1 grid grid-cols-3 gap-2"><input value={values.promptCreditPrice} onChange={(event) => update("promptCreditPrice", event.target.value)} type="number" min="0" step="0.0001" placeholder="in/M" className="nb-input min-w-0 px-2 text-sm" /><input value={values.completionCreditPrice} onChange={(event) => update("completionCreditPrice", event.target.value)} type="number" min="0" step="0.0001" placeholder="out/M" className="nb-input min-w-0 px-2 text-sm" /><input value={values.chatBaseCredits} onChange={(event) => update("chatBaseCredits", event.target.value)} type="number" min="0" step="0.0001" placeholder="base" className="nb-input min-w-0 px-2 text-sm" /></div></div>
      {showCapabilityToggles && <label className="flex items-center gap-2 text-xs font-bold whitespace-nowrap"><input type="checkbox" checked={values.supportsImages} onChange={(event) => update("supportsImages", event.target.checked)} className="nb-check" /> {labels.customModelSupportsImages}</label>}
      {showCapabilityToggles && <label className="flex items-center gap-2 text-xs font-bold whitespace-nowrap"><input type="checkbox" checked={values.supportsImageOutput} onChange={(event) => update("supportsImageOutput", event.target.checked)} className="nb-check" /> {labels.customModelSupportsImageOutput}</label>}
      {showCapabilityToggles && <label className="flex items-center gap-2 text-xs font-bold whitespace-nowrap"><input type="checkbox" checked={values.supportsTools} onChange={(event) => update("supportsTools", event.target.checked)} className="nb-check" /> {labels.customModelSupportsTools}</label>}
      <div className="flex gap-2"><button disabled={saving} type="button" onClick={onSave} className="nb-btn bg-green text-xs">{saving ? "…" : labels.save}</button><button disabled={saving} type="button" onClick={onCancel} className="nb-btn text-xs">Annuler</button></div>
    </div>
    <p className="text-xs font-medium text-muted">{labels.apiAliasHelp}</p>
    {error && <p className="text-xs font-bold text-red">{error}</p>}
  </div>;
}

function CreateCustomModelForm({ providers, labels, onCreated }: { providers: ProviderOption[]; labels: Labels; onCreated: () => void }) {
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [providerId, setProviderId] = useState(providers[0]?.id ?? "");
  const [category, setCategory] = useState("");
  const [contextLength, setContextLength] = useState("");
  const [promptCreditPrice, setPromptCreditPrice] = useState("");
  const [completionCreditPrice, setCompletionCreditPrice] = useState("");
  const [chatBaseCredits, setChatBaseCredits] = useState("");
  const [supportsImages, setSupportsImages] = useState(false);
  const [supportsImageOutput, setSupportsImageOutput] = useState(false);
  const [supportsTools, setSupportsTools] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (providers.length === 0) {
    return <div className="nb-card p-4 bg-paper"><p className="text-sm font-bold">{labels.noCustomProviders}</p></div>;
  }

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      await createCustomModelAction({
        id: id.trim(),
        providerId,
        name: name.trim() || id.trim(),
        category: category.trim() || undefined,
        contextLength: contextLength.trim() || undefined,
        promptCreditPrice,
        completionCreditPrice,
        chatBaseCredits: chatBaseCredits.trim() || undefined,
        supportsImages,
        supportsImageOutput,
        supportsTools,
      });
      setId(""); setName(""); setCategory(""); setContextLength(""); setPromptCreditPrice(""); setCompletionCreditPrice(""); setChatBaseCredits(""); setSupportsImages(false); setSupportsImageOutput(false); setSupportsTools(false);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="nb-card p-4 space-y-3 sm:p-5">
      <h3 className="font-black">{labels.addCustomModel}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold">{labels.customModelId}<input value={id} onChange={(event) => setId(event.target.value)} placeholder={labels.customModelIdPlaceholder} className="nb-input mt-1 w-full font-mono" /></label>
        <label className="text-xs font-bold">{labels.displayName}<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nom public" className="nb-input mt-1 w-full" /></label>
        <label className="text-xs font-bold">{labels.customModelProvider}
          <select value={providerId} onChange={(event) => setProviderId(event.target.value)} className="nb-input mt-1 w-full">
            {providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-bold">{labels.category}<input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Code, Raisonnement…" maxLength={60} className="nb-input mt-1 w-full" /></label>
        <label className="text-xs font-bold">Contexte (tokens)<input value={contextLength} onChange={(event) => setContextLength(event.target.value)} type="number" min="0" placeholder="128000" className="nb-input mt-1 w-full" /></label>
        <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={supportsImages} onChange={(event) => setSupportsImages(event.target.checked)} className="nb-check" /> {labels.customModelSupportsImages}</label>
        <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={supportsImageOutput} onChange={(event) => setSupportsImageOutput(event.target.checked)} className="nb-check" /> {labels.customModelSupportsImageOutput}</label>
        <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={supportsTools} onChange={(event) => setSupportsTools(event.target.checked)} className="nb-check" /> {labels.customModelSupportsTools}</label>
      </div>
      <div>
        <p className="text-xs font-bold">{labels.customModelPricingRequired}</p>
        <div className="mt-1 grid grid-cols-3 gap-2 sm:max-w-md">
          <input value={promptCreditPrice} onChange={(event) => setPromptCreditPrice(event.target.value)} type="number" min="0" step="0.0001" placeholder="in/M" className="nb-input min-w-0 px-2 text-sm" />
          <input value={completionCreditPrice} onChange={(event) => setCompletionCreditPrice(event.target.value)} type="number" min="0" step="0.0001" placeholder="out/M" className="nb-input min-w-0 px-2 text-sm" />
          <input value={chatBaseCredits} onChange={(event) => setChatBaseCredits(event.target.value)} type="number" min="0" step="0.0001" placeholder="base" className="nb-input min-w-0 px-2 text-sm" />
        </div>
      </div>
      {error && <p className="text-xs font-bold text-red">{error}</p>}
      <button disabled={saving || !id.trim() || !promptCreditPrice || !completionCreditPrice} type="button" onClick={submit} className="nb-btn bg-green disabled:opacity-50">{saving ? "…" : labels.save}</button>
    </div>
  );
}

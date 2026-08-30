"use client";

import { useState } from "react";
import {
  createProviderAction,
  deleteProviderAction,
  setProviderEnabledAction,
  updateProviderAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type ProviderRow = {
  id: string;
  name: string;
  baseUrl: string;
  enabled: boolean;
  modelCount: number;
};

type Labels = {
  createProvider: string;
  providerName: string;
  providerNamePlaceholder: string;
  baseUrl: string;
  apiKey: string;
  apiKeyPlaceholder: string;
  apiKeyEditPlaceholder: string;
  create: string;
  enabled: string;
  edit: string;
  save: string;
  cancel: string;
  delete: string;
  deleteConfirm: string;
  modelCount: string;
  noProviders: string;
  keyStoredNote: string;
};

export function ProvidersManager({
  providers,
  labels,
}: {
  providers: ProviderRow[];
  labels: Labels;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createProviderAction({ name, baseUrl, apiKey });
      setName("");
      setBaseUrl("");
      setApiKey("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Création impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="nb-card p-4 grid gap-3 sm:p-5 md:grid-cols-4">
        <label className="text-xs font-medium">
          {labels.providerName}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={labels.providerNamePlaceholder}
            required
            className="nb-input mt-1 w-full"
          />
        </label>
        <label className="text-xs font-medium">
          {labels.baseUrl}
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://api.openai.com/v1"
            required
            className="nb-input mt-1 w-full font-mono"
          />
        </label>
        <label className="text-xs font-medium">
          {labels.apiKey}
          <input
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={labels.apiKeyPlaceholder}
            required
            type="password"
            autoComplete="off"
            className="nb-input mt-1 w-full font-mono"
          />
        </label>
        <div className="flex items-end">
          <button disabled={busy} className="nb-btn bg-green w-full disabled:opacity-50">
            {busy ? "…" : labels.create}
          </button>
        </div>
        {error && <p className="text-sm font-medium text-red md:col-span-4">{error}</p>}
        <p className="text-xs font-medium text-muted md:col-span-4">{labels.keyStoredNote}</p>
      </form>

      <div className="grid gap-3">
        {providers.map((provider) => (
          <ProviderRowCard key={provider.id} provider={provider} labels={labels} />
        ))}
        {providers.length === 0 && (
          <div className="nb-card p-8 text-center font-medium text-muted">{labels.noProviders}</div>
        )}
      </div>
    </div>
  );
}

function ProviderRowCard({ provider, labels }: { provider: ProviderRow; labels: Labels }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(provider.name);
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateProviderAction({ id: provider.id, name, baseUrl, apiKey: apiKey || undefined });
      setApiKey("");
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Échec de la mise à jour.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(labels.deleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteProviderAction(provider.id);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Suppression impossible.");
      setBusy(false);
    }
  }

  return (
    <div className="nb-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{provider.name}</p>
          <p className="mt-0.5 truncate font-mono text-xs text-muted">{provider.baseUrl}</p>
          <p className="mt-1 text-xs font-medium text-muted">
            {labels.modelCount}: {provider.modelCount}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-medium">
            <input
              type="checkbox"
              defaultChecked={provider.enabled}
              className="nb-check"
              onChange={async (e) => {
                await setProviderEnabledAction(provider.id, e.target.checked);
                router.refresh();
              }}
            />
            {labels.enabled}
          </label>
          <button type="button" onClick={() => setEditing((v) => !v)} className="nb-btn bg-blue px-3 py-1.5 text-xs">
            {editing ? labels.cancel : labels.edit}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="nb-btn bg-pink px-3 py-1.5 text-xs disabled:opacity-50"
          >
            {labels.delete}
          </button>
        </div>
      </div>
      {editing && (
        <div className="mt-4 grid gap-3 border-t border-ink pt-4 sm:grid-cols-3">
          <label className="text-xs font-medium">
            {labels.providerName}
            <input value={name} onChange={(e) => setName(e.target.value)} className="nb-input mt-1 w-full" />
          </label>
          <label className="text-xs font-medium">
            {labels.baseUrl}
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="nb-input mt-1 w-full font-mono"
            />
          </label>
          <label className="text-xs font-medium">
            {labels.apiKey}
            <input
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={labels.apiKeyEditPlaceholder}
              type="password"
              autoComplete="off"
              className="nb-input mt-1 w-full font-mono"
            />
          </label>
          <div className="sm:col-span-3 flex gap-2">
            <button disabled={busy} type="button" onClick={save} className="nb-btn bg-green text-xs">
              {busy ? "…" : labels.save}
            </button>
          </div>
          {error && <p className="text-sm font-medium text-red sm:col-span-3">{error}</p>}
        </div>
      )}
    </div>
  );
}

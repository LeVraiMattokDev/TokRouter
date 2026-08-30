"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  createChangelogEntryAction,
  deleteChangelogEntryAction,
  updateChangelogEntryAction,
  type ChangelogInput,
} from "@/lib/actions";
import { CHANGELOG_TYPES, type ChangelogEntry } from "@/lib/changelog";

const TYPE_LABEL: Record<string, string> = {
  feature: "Nouveauté",
  fix: "Correctif",
  breaking: "Rupture",
};

function emptyEntry(): ChangelogInput {
  return {
    // Date du jour, format ISO court : la valeur attendue par l'input `date`.
    entryDate: new Date().toISOString().slice(0, 10),
    type: "feature",
    titleFr: "",
    titleEn: "",
    descriptionFr: "",
    descriptionEn: "",
    published: true,
  };
}

function EntryForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: ChangelogInput;
  submitLabel: string;
  onSubmit: (input: ChangelogInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState<ChangelogInput>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function field<K extends keyof ChangelogInput>(key: K, value: ChangelogInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await onSubmit(form);
          setForm(initial);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Enregistrement impossible");
        } finally {
          setBusy(false);
        }
      }}
      className="nb-card space-y-4 p-5"
    >
      {error && <p className="notice notice-danger">{error}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="changelog-date" className="auth-label">
            Date
          </label>
          <input
            id="changelog-date"
            type="date"
            required
            value={form.entryDate}
            onChange={(e) => field("entryDate", e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label htmlFor="changelog-type" className="auth-label">
            Type
          </label>
          <select
            id="changelog-type"
            value={form.type}
            onChange={(e) => field("type", e.target.value)}
            className="nb-input w-full"
          >
            {CHANGELOG_TYPES.map((type) => (
              <option key={type} value={type}>
                {TYPE_LABEL[type]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="changelog-title-fr" className="auth-label">
            Titre (français)
          </label>
          <input
            id="changelog-title-fr"
            required
            value={form.titleFr}
            onChange={(e) => field("titleFr", e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label htmlFor="changelog-title-en" className="auth-label">
            Titre (anglais)
          </label>
          <input
            id="changelog-title-en"
            required
            value={form.titleEn}
            onChange={(e) => field("titleEn", e.target.value)}
            className="nb-input w-full"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="changelog-desc-fr" className="auth-label">
            Description (français)
          </label>
          <textarea
            id="changelog-desc-fr"
            required
            rows={4}
            value={form.descriptionFr}
            onChange={(e) => field("descriptionFr", e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label htmlFor="changelog-desc-en" className="auth-label">
            Description (anglais)
          </label>
          <textarea
            id="changelog-desc-en"
            required
            rows={4}
            value={form.descriptionEn}
            onChange={(e) => field("descriptionEn", e.target.value)}
            className="nb-input w-full"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          className="nb-check"
          checked={form.published}
          onChange={(e) => field("published", e.target.checked)}
        />
        Publiée sur /changelog
      </label>

      <div className="flex flex-wrap gap-3">
        <button disabled={busy} className="nb-btn bg-blue disabled:opacity-50">
          {busy ? "…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="nb-btn">
            Annuler
          </button>
        )}
      </div>
    </form>
  );
}

export function ChangelogManager({ entries }: { entries: ChangelogEntry[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  function toInput(entry: ChangelogEntry): ChangelogInput {
    return {
      entryDate: entry.entryDate,
      type: entry.type,
      titleFr: entry.titleFr,
      titleEn: entry.titleEn,
      descriptionFr: entry.descriptionFr,
      descriptionEn: entry.descriptionEn,
      published: entry.published,
    };
  }

  return (
    <div className="space-y-6">
      {creating ? (
        <EntryForm
          initial={emptyEntry()}
          submitLabel="Créer l'entrée"
          onSubmit={async (input) => {
            await createChangelogEntryAction(input);
            setCreating(false);
            router.refresh();
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <button type="button" onClick={() => setCreating(true)} className="nb-btn bg-blue">
          + Nouvelle entrée
        </button>
      )}

      {entries.length === 0 ? (
        <p className="admin-empty">
          Aucune entrée. La page /changelog affiche un message d&apos;attente tant que rien
          n&apos;est publié.
        </p>
      ) : (
        <ul className="space-y-3">
          {entries.map((entry) => (
            <li key={entry.id}>
              {editingId === entry.id ? (
                <EntryForm
                  initial={toInput(entry)}
                  submitLabel="Enregistrer"
                  onSubmit={async (input) => {
                    await updateChangelogEntryAction(entry.id, input);
                    setEditingId(null);
                    router.refresh();
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <div className="nb-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-muted">
                      {entry.entryDate}
                    </span>
                    <span className="nb-tag text-xs">{TYPE_LABEL[entry.type]}</span>
                    {!entry.published && (
                      <span className="nb-tag bg-pink text-xs">Brouillon</span>
                    )}
                  </div>
                  <p className="mt-2 font-semibold">{entry.titleFr}</p>
                  <p className="mt-1 text-sm text-muted">{entry.descriptionFr}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(entry.id)}
                      className="nb-btn py-1 text-xs"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          !confirm(
                            `Supprimer définitivement « ${entry.titleFr} » ? Cette entrée disparaîtra de /changelog.`,
                          )
                        ) {
                          return;
                        }
                        await deleteChangelogEntryAction(entry.id);
                        router.refresh();
                      }}
                      className="nb-btn bg-pink py-1 text-xs"
                    >
                      Supprimer
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

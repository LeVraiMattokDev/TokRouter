"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  createSubprocessorAction,
  deleteSubprocessorAction,
  updateSubprocessorAction,
  type SubprocessorInput,
} from "@/lib/actions";
import { SUBPROCESSOR_CATEGORIES, type Subprocessor } from "@/lib/subprocessors";

const CATEGORY_LABEL: Record<string, string> = {
  payment: "Paiement",
  "ai-inference": "Inférence IA",
  hosting: "Hébergement",
  email: "E-mail",
};

function emptyInput(sortOrder: number): SubprocessorInput {
  return {
    name: "",
    category: "hosting",
    roleFr: "",
    roleEn: "",
    dataSharedFr: "",
    dataSharedEn: "",
    region: "",
    retentionPolicy: "",
    policyUrl: "",
    sortOrder,
  };
}

function SubprocessorForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: SubprocessorInput;
  submitLabel: string;
  onSubmit: (input: SubprocessorInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [form, setForm] = useState<SubprocessorInput>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function field<K extends keyof SubprocessorInput>(key: K, value: SubprocessorInput[K]) {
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

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="sub-name" className="auth-label">
            Nom
          </label>
          <input
            id="sub-name"
            required
            value={form.name}
            onChange={(e) => field("name", e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label htmlFor="sub-category" className="auth-label">
            Catégorie
          </label>
          <select
            id="sub-category"
            value={form.category}
            onChange={(e) => field("category", e.target.value)}
            className="nb-input w-full"
          >
            {SUBPROCESSOR_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABEL[category]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="sub-role-fr" className="auth-label">
            Rôle (français)
          </label>
          <input
            id="sub-role-fr"
            required
            value={form.roleFr}
            onChange={(e) => field("roleFr", e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label htmlFor="sub-role-en" className="auth-label">
            Rôle (anglais)
          </label>
          <input
            id="sub-role-en"
            required
            value={form.roleEn}
            onChange={(e) => field("roleEn", e.target.value)}
            className="nb-input w-full"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="sub-data-fr" className="auth-label">
            Données partagées (français)
          </label>
          <textarea
            id="sub-data-fr"
            required
            rows={3}
            value={form.dataSharedFr}
            onChange={(e) => field("dataSharedFr", e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label htmlFor="sub-data-en" className="auth-label">
            Données partagées (anglais)
          </label>
          <textarea
            id="sub-data-en"
            required
            rows={3}
            value={form.dataSharedEn}
            onChange={(e) => field("dataSharedEn", e.target.value)}
            className="nb-input w-full"
          />
        </div>
      </div>

      <div>
        <label htmlFor="sub-region" className="auth-label">
          Région d&apos;hébergement / transferts
        </label>
        <input
          id="sub-region"
          value={form.region}
          onChange={(e) => field("region", e.target.value)}
          className="nb-input w-full"
        />
        <p className="field-help">
          Laissez vide tant que l&apos;information n&apos;est pas confirmée : /providers affichera
          « non communiqué » plutôt qu&apos;une affirmation invérifiable.
        </p>
      </div>

      <div>
        <label htmlFor="sub-retention" className="auth-label">
          Politique de conservation
        </label>
        <input
          id="sub-retention"
          value={form.retentionPolicy}
          onChange={(e) => field("retentionPolicy", e.target.value)}
          className="nb-input w-full"
        />
        <p className="field-help">Même règle : vide = non publié.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="sub-policy" className="auth-label">
            URL de la politique de confidentialité
          </label>
          <input
            id="sub-policy"
            type="url"
            placeholder="https://…"
            value={form.policyUrl}
            onChange={(e) => field("policyUrl", e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label htmlFor="sub-order" className="auth-label">
            Ordre d&apos;affichage
          </label>
          <input
            id="sub-order"
            type="number"
            step={1}
            value={form.sortOrder}
            onChange={(e) => field("sortOrder", Number(e.target.value))}
            className="nb-input w-full font-mono"
          />
        </div>
      </div>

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

export function SubprocessorsManager({ subprocessors }: { subprocessors: Subprocessor[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const missingFields = subprocessors.filter(
    (sub) => sub.region.trim() === "" || sub.retentionPolicy.trim() === "",
  );

  function toInput(sub: Subprocessor): SubprocessorInput {
    return {
      name: sub.name,
      category: sub.category,
      roleFr: sub.roleFr,
      roleEn: sub.roleEn,
      dataSharedFr: sub.dataSharedFr,
      dataSharedEn: sub.dataSharedEn,
      region: sub.region,
      retentionPolicy: sub.retentionPolicy,
      policyUrl: sub.policyUrl ?? "",
      sortOrder: sub.sortOrder,
    };
  }

  return (
    <div className="space-y-6">
      {missingFields.length > 0 && (
        <p className="notice">
          <span>
            {missingFields.length} sous-traitant(s) ont encore une région ou une durée de
            conservation non renseignée : {missingFields.map((s) => s.name).join(", ")}. Ces champs
            s&apos;affichent « non communiqué » sur /providers.
          </span>
        </p>
      )}

      {creating ? (
        <SubprocessorForm
          initial={emptyInput(subprocessors.length)}
          submitLabel="Ajouter le sous-traitant"
          onSubmit={async (input) => {
            await createSubprocessorAction(input);
            setCreating(false);
            router.refresh();
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <button type="button" onClick={() => setCreating(true)} className="nb-btn bg-blue">
          + Nouveau sous-traitant
        </button>
      )}

      {subprocessors.length === 0 ? (
        <p className="admin-empty">Aucun sous-traitant enregistré.</p>
      ) : (
        <ul className="space-y-3">
          {subprocessors.map((sub) => (
            <li key={sub.id}>
              {editingId === sub.id ? (
                <SubprocessorForm
                  initial={toInput(sub)}
                  submitLabel="Enregistrer"
                  onSubmit={async (input) => {
                    await updateSubprocessorAction(sub.id, input);
                    setEditingId(null);
                    router.refresh();
                  }}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <div className="nb-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="nb-tag text-xs">{CATEGORY_LABEL[sub.category]}</span>
                    <p className="font-semibold">{sub.name}</p>
                  </div>
                  <p className="mt-2 text-sm text-muted">{sub.roleFr}</p>
                  <dl className="mt-2 grid gap-x-4 text-xs sm:grid-cols-2">
                    <div className="flex gap-2 py-0.5">
                      <dt className="text-muted">Région :</dt>
                      <dd>{sub.region || <em className="text-red">non renseignée</em>}</dd>
                    </div>
                    <div className="flex gap-2 py-0.5">
                      <dt className="text-muted">Conservation :</dt>
                      <dd>
                        {sub.retentionPolicy || <em className="text-red">non renseignée</em>}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(sub.id)}
                      className="nb-btn py-1 text-xs"
                    >
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (
                          !confirm(
                            `Retirer « ${sub.name} » du registre public ? Ce registre est une information légale : ne retirez une ligne que si le sous-traitant n'est réellement plus utilisé.`,
                          )
                        ) {
                          return;
                        }
                        await deleteSubprocessorAction(sub.id);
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

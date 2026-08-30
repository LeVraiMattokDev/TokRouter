"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { savePinllmPlanEntitlementAction } from "@/lib/actions";

type Plan = { id: string; name: string; active: boolean };
type Mapping = {
  id: string;
  planId: string;
  edition: string;
  featureCodes: string[];
  version: number;
  active: boolean;
  updatedAt: Date;
};

export function PinllmEntitlementsManager({
  plans,
  latestMappings,
  featureCodes,
}: {
  plans: Plan[];
  latestMappings: Record<string, Mapping>;
  featureCodes: string[];
}) {
  return (
    <div className="space-y-4">
      {plans.map((plan) => (
        <PlanEntitlementEditor
          key={plan.id}
          plan={plan}
          mapping={latestMappings[plan.id]}
          featureCodes={featureCodes}
        />
      ))}
      {plans.length === 0 && (
        <div className="nb-card p-6 text-sm text-muted">Créez d’abord un plan TokRouter avant de lui associer des droits PinLLM.</div>
      )}
    </div>
  );
}

function PlanEntitlementEditor({
  plan,
  mapping,
  featureCodes,
}: {
  plan: Plan;
  mapping?: Mapping;
  featureCodes: string[];
}) {
  const router = useRouter();
  const [edition, setEdition] = useState(mapping?.edition ?? "pro");
  const [enabled, setEnabled] = useState(mapping?.active ?? false);
  const [selected, setSelected] = useState<string[]>(mapping?.featureCodes ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleFeature(code: string) {
    setSelected((current) => current.includes(code)
      ? current.filter((value) => value !== code)
      : [...current, code]);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await savePinllmPlanEntitlementAction({
        planId: plan.id,
        edition: edition as "free" | "pro" | "team",
        featureCodes: selected,
        enabled,
      });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer les droits PinLLM.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="nb-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{plan.name}</h3>
          <p className="mt-1 text-xs text-muted">
            {mapping ? `Dernière version : v${mapping.version}${mapping.active ? " active" : " inactive"}` : "Aucun entitlement configuré"}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="nb-check"
          />
          Émettre des droits PinLLM
        </label>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[12rem_1fr]">
        <label className="text-sm font-medium">
          Édition
          <select value={edition} onChange={(event) => setEdition(event.target.value)} className="nb-input mt-1 w-full">
            <option value="free">free</option>
            <option value="pro">pro</option>
            <option value="team">team</option>
          </select>
        </label>
        <fieldset>
          <legend className="text-sm font-medium">Fonctionnalités autorisées</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {featureCodes.map((code) => (
              <label key={code} className="flex items-center gap-2 text-xs font-medium text-muted">
                <input
                  type="checkbox"
                  checked={selected.includes(code)}
                  onChange={() => toggleFeature(code)}
                  className="nb-check"
                />
                {code}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {error && <p className="mt-4 text-sm font-medium text-red">{error}</p>}
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-ink/20 pt-4">
        <p className="text-xs text-muted">Sauvegarder crée une nouvelle version, sans modifier la facturation Stripe ni les crédits.</p>
        <button type="button" className="nb-btn bg-blue shrink-0" onClick={save} disabled={saving}>
          {saving ? "Enregistrement…" : "Publier la version"}
        </button>
      </div>
    </section>
  );
}


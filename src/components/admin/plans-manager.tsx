"use client";

import { useState } from "react";
import {
  createPlanAction,
  deletePlanAction,
  setPlanActiveAction,
  updatePlanAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type PlanRow = {
  id: string;
  name: string;
  description: string | null;
  priceEuros: string;
  price: string;
  creditsRaw: string;
  credits: string;
  active: boolean;
  hasSubscriptions: boolean;
};

type Labels = {
  createPlan: string;
  planName: string;
  planPrice: string;
  planCredits: string;
  planActive: string;
  save: string;
  delete: string;
  deleteConfirm: string;
  deleteBlocked: string;
};

export function PlansManager({
  plans,
  labels,
}: {
  plans: PlanRow[];
  labels: Labels;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [credits, setCredits] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createPlanAction({
        name,
        description,
        priceEuros: Number(price),
        creditsPerMonth: Number(credits),
      });
      setName("");
      setDescription("");
      setPrice("");
      setCredits("");
      router.refresh();
    } catch {
      setError("Création impossible (vérifie la clé Stripe et les valeurs).");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={create}
        className="nb-card p-4 grid gap-3 items-end sm:p-5 md:grid-cols-5"
      >
        <div className="md:col-span-2">
          <label className="block text-xs text-muted mb-1">
            {labels.planName}
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label className="block text-xs text-muted mb-1">
            {labels.planPrice}
          </label>
          <input
            required
            type="number"
            min="0.5"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <div>
          <label className="block text-xs text-muted mb-1">
            {labels.planCredits}
          </label>
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            className="nb-input w-full"
          />
        </div>
        <button
          disabled={busy}
          className="nb-btn bg-green disabled:opacity-50"
        >
          {busy ? "…" : labels.createPlan}
        </button>
        <div className="md:col-span-5">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optionnelle)"
            className="nb-input w-full"
          />
          {error && (
            <p className="mt-2 text-sm font-bold text-red">{error}</p>
          )}
        </div>
      </form>

      <div className="nb-card p-3 overflow-x-auto sm:p-5">
        <table className="min-w-[920px] w-full text-sm">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="py-2">{labels.planName}</th>
              <th className="py-2 text-right">{labels.planPrice}</th>
              <th className="py-2 text-right">{labels.planCredits}</th>
              <th className="py-2 text-right">{labels.planActive}</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <PlanTableRow key={p.id} plan={p} labels={labels} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PlanTableRow({
  plan,
  labels,
}: {
  plan: PlanRow;
  labels: Labels;
}) {
  const router = useRouter();
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description ?? "");
  const [price, setPrice] = useState(plan.priceEuros);
  const [credits, setCredits] = useState(plan.creditsRaw);
  const [active, setActive] = useState(plan.active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updatePlanAction({
        planId: plan.id,
        name,
        description,
        priceEuros: Number(price),
        creditsPerMonth: Number(credits),
        active,
      });
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Sauvegarde impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (plan.hasSubscriptions) {
      setError(labels.deleteBlocked);
      return;
    }
    if (!window.confirm(labels.deleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      await deletePlanAction(plan.id);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Suppression impossible.");
      setBusy(false);
    }
  }

  return (
    <tr className="border-b border-ink/20 align-top">
      <td className="py-2 pr-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="nb-input w-full"
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
          className="nb-input mt-2 w-full"
        />
        {error && <p className="mt-2 text-xs font-bold text-red">{error}</p>}
      </td>
      <td className="py-2 text-right">
        <input
          type="number"
          min="0.5"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="nb-input w-28 text-right"
        />
        <p className="mt-1 text-xs text-muted">{plan.price}</p>
      </td>
      <td className="py-2 text-right">
        <input
          type="number"
          min="0.01"
          step="0.01"
          value={credits}
          onChange={(e) => setCredits(e.target.value)}
          className="nb-input w-28 text-right"
        />
        <p className="mt-1 text-xs text-muted">{plan.credits}</p>
      </td>
      <td className="py-2 text-right">
        <input
          type="checkbox"
          checked={active}
          className="nb-check ml-auto"
          onChange={async (e) => {
            const next = e.target.checked;
            setActive(next);
            await setPlanActiveAction(plan.id, next);
            router.refresh();
          }}
        />
      </td>
      <td className="py-2 text-right">
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="nb-btn bg-green px-3 py-1.5 disabled:opacity-50"
          >
            {busy ? "…" : labels.save}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="nb-btn bg-pink px-3 py-1.5 disabled:opacity-50"
            title={plan.hasSubscriptions ? labels.deleteBlocked : undefined}
          >
            {labels.delete}
          </button>
        </div>
      </td>
    </tr>
  );
}

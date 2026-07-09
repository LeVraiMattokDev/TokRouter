"use client";

import { useState } from "react";
import { createPlanAction, setPlanActiveAction } from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type PlanRow = {
  id: string;
  name: string;
  description: string | null;
  price: string;
  credits: string;
  active: boolean;
};

type Labels = {
  createPlan: string;
  planName: string;
  planPrice: string;
  planCredits: string;
  planActive: string;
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
        <table className="min-w-[560px] w-full text-sm">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="py-2">{labels.planName}</th>
              <th className="py-2 text-right">{labels.planPrice}</th>
              <th className="py-2 text-right">{labels.planCredits}</th>
              <th className="py-2 text-right">{labels.planActive}</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.id} className="border-b border-ink/20">
                <td className="py-2">
                  <p className="font-medium">{p.name}</p>
                  {p.description && (
                    <p className="text-xs text-muted">{p.description}</p>
                  )}
                </td>
                <td className="py-2 text-right">{p.price}</td>
                <td className="py-2 text-right">{p.credits}</td>
                <td className="py-2 text-right">
                  <input
                    type="checkbox"
                    defaultChecked={p.active}
                    className="nb-check"
                    onChange={async (e) => {
                      await setPlanActiveAction(p.id, e.target.checked);
                      router.refresh();
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

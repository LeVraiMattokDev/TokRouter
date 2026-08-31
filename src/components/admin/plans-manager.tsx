"use client";

import { useState } from "react";
import {
  createPlanAction,
  deletePlanAction,
  setPlanActiveAction,
  updatePlanAction,
} from "@/lib/actions";
import { createTeamPlanAction, setPlanKindAction } from "@/lib/team-actions";
import { useRouter } from "@/i18n/navigation";

type PlanKind = "individual" | "team";

type PlanRow = {
  id: string;
  name: string;
  description: string | null;
  priceEuros: string;
  price: string;
  creditsRaw: string;
  credits: string;
  active: boolean;
  kind: PlanKind;
  hasSubscriptions: boolean;
};

type Labels = {
  createPlan: string;
  planName: string;
  planPrice: string;
  planCredits: string;
  planActive: string;
  planKind: string;
  kindIndividual: string;
  kindTeam: string;
  perSeatSuffix: string;
  perSeatHint: string;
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
  const [kind, setKind] = useState<PlanKind>("individual");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isTeam = kind === "team";

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Une offre d'équipe crée un produit Stripe distinct, dont la quantité
      // suivra le nombre de sièges — d'où deux actions et non un paramètre.
      if (isTeam) {
        await createTeamPlanAction({
          name,
          description,
          pricePerSeatEuros: Number(price),
          creditsPerSeatPerMonth: Number(credits),
        });
      } else {
        await createPlanAction({
          name,
          description,
          priceEuros: Number(price),
          creditsPerMonth: Number(credits),
        });
      }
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
      {/* Create form */}
      <form
        onSubmit={create}
        className="nb-card p-4 grid gap-3 sm:p-5 md:grid-cols-5"
      >
        <div className="md:col-span-2">
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.planName}
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="nb-input w-full"
            placeholder="ex: Starter"
          />
        </div>
        <div>
          <label className="block text-xs font-medium uppercase mb-1" htmlFor="plan-kind">
            {labels.planKind}
          </label>
          <select
            id="plan-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value === "team" ? "team" : "individual")}
            className="nb-input w-full"
          >
            <option value="individual">{labels.kindIndividual}</option>
            <option value="team">{labels.kindTeam}</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.planPrice} (€){isTeam ? ` ${labels.perSeatSuffix}` : ""}
          </label>
          <input
            required
            type="number"
            min="0.5"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="nb-input w-full font-mono"
            placeholder="9.99"
          />
        </div>
        <div>
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.planCredits}{isTeam ? ` ${labels.perSeatSuffix}` : ""}
          </label>
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            className="nb-input w-full font-mono"
            placeholder="100"
          />
        </div>
        {/* La confusion « par siège / au total » est la source d'erreur
            évidente sur une offre d'équipe : on la lève à l'écran. */}
        {isTeam && (
          <p className="md:col-span-5 text-xs text-muted">{labels.perSeatHint}</p>
        )}
        <div className="md:col-span-5">
          <label className="block text-xs font-medium uppercase mb-1">
            Description
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optionnelle)"
            className="nb-input w-full"
          />
        </div>
        <div className="flex items-end gap-2 md:col-span-5">
          <button
            disabled={busy}
            className="nb-btn bg-green disabled:opacity-50"
          >
            {busy ? "…" : labels.createPlan}
          </button>
          {error && (
            <p className="text-sm font-medium text-red">{error}</p>
          )}
        </div>
      </form>

      {/* Desktop table */}
      <div className="hidden md:block nb-card p-3 overflow-x-auto sm:p-5">
        <table className="min-w-[760px] w-full text-sm">
          <thead>
            <tr className="text-left border-b border-ink">
              <th className="py-2 font-semibold">{labels.planName}</th>
              <th className="py-2 font-semibold">{labels.planKind}</th>
              <th className="py-2 text-right font-semibold">{labels.planPrice}</th>
              <th className="py-2 text-right font-semibold">{labels.planCredits}</th>
              <th className="py-2 text-right font-semibold">{labels.planActive}</th>
              <th className="py-2 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <PlanTableRow key={p.id} plan={p} labels={labels} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="grid gap-3 md:hidden">
        {plans.map((p) => (
          <PlanCard key={p.id} plan={p} labels={labels} />
        ))}
      </div>
    </div>
  );
}

function PlanCard({
  plan,
  labels,
}: {
  plan: PlanRow;
  labels: Labels;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(plan.active);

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
    <div className="nb-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-sm">{plan.name}</p>
          {plan.description && (
            <p className="text-xs text-muted mt-0.5">{plan.description}</p>
          )}
        </div>
        <span className={`nb-tag text-xs ${plan.active ? "bg-green" : "bg-pink"}`}>
          {plan.active ? "✓" : "✕"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="nb-tag text-xs">
          {plan.kind === "team" ? labels.kindTeam : labels.kindIndividual}
        </span>
        <span className="font-mono font-medium">{plan.price}</span>
        <span className="text-muted">{plan.credits} crédits</span>
        {plan.kind === "team" && (
          <span className="w-full text-xs text-muted">{labels.perSeatSuffix}</span>
        )}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={active}
            className="nb-check"
            onChange={async (e) => {
              const next = e.target.checked;
              setActive(next);
              await setPlanActiveAction(plan.id, next);
              router.refresh();
            }}
          />
          <span className="font-medium">{labels.planActive}</span>
        </label>
        {plan.hasSubscriptions && (
          // L'information est portée par le pictogramme et l'infobulle, pas par
          // la couleur : l'accent est réservé à l'action principale de l'écran.
          <span className="nb-tag text-xs" title={labels.deleteBlocked}>
            👥
          </span>
        )}
      </div>
      {error && <p className="text-xs font-medium text-red">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={remove}
          className="nb-btn bg-pink py-1 px-2 text-xs disabled:opacity-50"
          title={plan.hasSubscriptions ? labels.deleteBlocked : undefined}
        >
          {labels.delete}
        </button>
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
  const [kind, setKind] = useState<PlanKind>(plan.kind);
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
    <tr className="border-b border-ink/20 align-top hover:bg-yellow/10">
      <td className="py-2 pr-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="nb-input w-full text-sm"
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
          className="nb-input mt-2 w-full text-sm"
        />
        {error && <p className="mt-2 text-xs font-medium text-red">{error}</p>}
      </td>
      <td className="py-2 pr-2">
        <select
          value={kind}
          aria-label={labels.planKind}
          onChange={async (e) => {
            const next = e.target.value === "team" ? "team" : "individual";
            setKind(next);
            await setPlanKindAction(plan.id, next);
            router.refresh();
          }}
          className="nb-input text-xs"
        >
          <option value="individual">{labels.kindIndividual}</option>
          <option value="team">{labels.kindTeam}</option>
        </select>
        {kind === "team" && (
          <p className="mt-1 text-xs text-muted">{labels.perSeatSuffix}</p>
        )}
      </td>
      <td className="py-2 text-right">
        <input
          type="number"
          min="0.5"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          className="nb-input w-28 text-right font-mono text-sm"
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
          className="nb-input w-28 text-right font-mono text-sm"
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
            className="nb-btn bg-green px-3 py-1.5 disabled:opacity-50 text-xs"
          >
            {busy ? "…" : labels.save}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="nb-btn bg-pink px-3 py-1.5 disabled:opacity-50 text-xs"
            title={plan.hasSubscriptions ? labels.deleteBlocked : undefined}
          >
            {labels.delete}
          </button>
        </div>
      </td>
    </tr>
  );
}

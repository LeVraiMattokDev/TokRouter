"use client";

import { useState } from "react";
import {
  createClaimCodeAction,
  deleteClaimCodeAction,
  setClaimCodeActiveAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type ClaimCodeRow = {
  id: string;
  code: string;
  credits: string;
  maxRedemptions: number | null;
  redemptionCount: number;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
};

type Labels = {
  createCode: string;
  codeLabel: string;
  codePlaceholder: string;
  creditsLabel: string;
  maxRedemptionsLabel: string;
  maxRedemptionsPlaceholder: string;
  expiresInDaysLabel: string;
  expiresInDaysPlaceholder: string;
  active: string;
  delete: string;
  deleteConfirm: string;
  redemptions: string;
  expiresAt: string;
  never: string;
  unlimited: string;
  copy: string;
  copied: string;
};

export function ClaimCodesManager({
  codes,
  labels,
}: {
  codes: ClaimCodeRow[];
  labels: Labels;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [credits, setCredits] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const result = await createClaimCodeAction({
        code: code.trim() || undefined,
        credits: Number(credits),
        maxRedemptions: maxRedemptions.trim() ? Number(maxRedemptions) : null,
        expiresInDays: expiresInDays.trim() ? Number(expiresInDays) : null,
      });
      setCode("");
      setCredits("");
      setMaxRedemptions("");
      setExpiresInDays("");
      setCreated(result.code);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Création impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={create}
        className="nb-card p-4 grid gap-3 sm:p-5 md:grid-cols-4"
      >
        <div>
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.codeLabel}
          </label>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="nb-input w-full font-mono uppercase"
            placeholder={labels.codePlaceholder}
          />
        </div>
        <div>
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.creditsLabel}
          </label>
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            className="nb-input w-full font-mono"
            placeholder="10"
          />
        </div>
        <div>
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.maxRedemptionsLabel}
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={maxRedemptions}
            onChange={(e) => setMaxRedemptions(e.target.value)}
            className="nb-input w-full font-mono"
            placeholder={labels.maxRedemptionsPlaceholder}
          />
        </div>
        <div>
          <label className="block text-xs font-medium uppercase mb-1">
            {labels.expiresInDaysLabel}
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(e.target.value)}
            className="nb-input w-full font-mono"
            placeholder={labels.expiresInDaysPlaceholder}
          />
        </div>
        <div className="flex items-end gap-2 md:col-span-4">
          <button
            disabled={busy}
            className="nb-btn bg-green disabled:opacity-50"
          >
            {busy ? "…" : labels.createCode}
          </button>
          {error && <p className="text-sm font-medium text-red">{error}</p>}
          {created && (
            <p className="text-sm font-medium">
              ✓ <span className="font-mono">{created}</span>
            </p>
          )}
        </div>
      </form>

      {/* Desktop table */}
      <div className="hidden md:block nb-card p-3 overflow-x-auto sm:p-5">
        <table className="min-w-[820px] w-full text-sm">
          <thead>
            <tr className="text-left border-b border-ink">
              <th className="py-2 font-semibold">{labels.codeLabel}</th>
              <th className="py-2 text-right font-semibold">{labels.creditsLabel}</th>
              <th className="py-2 text-right font-semibold">{labels.redemptions}</th>
              <th className="py-2 text-right font-semibold">{labels.expiresAt}</th>
              <th className="py-2 text-right font-semibold">{labels.active}</th>
              <th className="py-2 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {codes.map((c) => (
              <ClaimCodeTableRow key={c.id} code={c} labels={labels} />
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="grid gap-3 md:hidden">
        {codes.map((c) => (
          <ClaimCodeCard key={c.id} code={c} labels={labels} />
        ))}
      </div>
    </div>
  );
}

function useCopy(value: string) {
  const [copied, setCopied] = useState(false);
  return {
    copied,
    copy: async () => {
      try {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        /* clipboard indisponible */
      }
    },
  };
}

function ClaimCodeCard({
  code,
  labels,
}: {
  code: ClaimCodeRow;
  labels: Labels;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(code.active);
  const { copied, copy } = useCopy(code.code);

  async function remove() {
    if (!window.confirm(labels.deleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteClaimCodeAction(code.id);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Suppression impossible.");
      setBusy(false);
    }
  }

  return (
    <div className="nb-card p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={copy}
          className="font-mono font-medium text-sm text-left break-all"
          title={labels.copy}
        >
          {code.code} {copied ? "✓" : ""}
        </button>
        <span className={`nb-tag text-xs shrink-0 ${code.active ? "bg-green" : "bg-pink"}`}>
          {code.active ? "✓" : "✕"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <span className="font-mono font-medium">{code.credits} crédits</span>
        <span className="text-muted">
          {labels.redemptions} : {code.redemptionCount}/{code.maxRedemptions ?? "∞"}
        </span>
      </div>
      <p className="text-xs text-muted">
        {labels.expiresAt} :{" "}
        {code.expiresAt ? new Date(code.expiresAt).toLocaleDateString() : labels.never}
      </p>
      <label className="flex items-center gap-1.5 text-xs">
        <input
          type="checkbox"
          checked={active}
          className="nb-check"
          onChange={async (e) => {
            const next = e.target.checked;
            setActive(next);
            await setClaimCodeActiveAction(code.id, next);
            router.refresh();
          }}
        />
        <span className="font-medium">{labels.active}</span>
      </label>
      {error && <p className="text-xs font-medium text-red">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={remove}
          className="nb-btn bg-pink py-1 px-2 text-xs disabled:opacity-50"
        >
          {labels.delete}
        </button>
      </div>
    </div>
  );
}

function ClaimCodeTableRow({
  code,
  labels,
}: {
  code: ClaimCodeRow;
  labels: Labels;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(code.active);
  const { copied, copy } = useCopy(code.code);

  async function remove() {
    if (!window.confirm(labels.deleteConfirm)) return;
    setBusy(true);
    setError(null);
    try {
      await deleteClaimCodeAction(code.id);
      router.refresh();
    } catch (err) {
      setError((err as Error).message || "Suppression impossible.");
      setBusy(false);
    }
  }

  return (
    <tr className="border-b border-ink/20 align-top hover:bg-yellow/10">
      <td className="py-2 pr-2">
        <button
          type="button"
          onClick={copy}
          className="font-mono font-medium text-sm"
          title={labels.copy}
        >
          {code.code} {copied ? "✓" : ""}
        </button>
        {error && <p className="mt-2 text-xs font-medium text-red">{error}</p>}
      </td>
      <td className="py-2 text-right font-mono font-medium">{code.credits}</td>
      <td className="py-2 text-right text-sm">
        {code.redemptionCount}/{code.maxRedemptions ?? "∞"}
      </td>
      <td className="py-2 text-right text-xs text-muted">
        {code.expiresAt ? new Date(code.expiresAt).toLocaleDateString() : labels.never}
      </td>
      <td className="py-2 text-right">
        <input
          type="checkbox"
          checked={active}
          className="nb-check ml-auto"
          onChange={async (e) => {
            const next = e.target.checked;
            setActive(next);
            await setClaimCodeActiveAction(code.id, next);
            router.refresh();
          }}
        />
      </td>
      <td className="py-2 text-right">
        <button
          type="button"
          disabled={busy}
          onClick={remove}
          className="nb-btn bg-pink px-3 py-1.5 disabled:opacity-50 text-xs"
        >
          {labels.delete}
        </button>
      </td>
    </tr>
  );
}

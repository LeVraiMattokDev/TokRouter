"use client";

import { useState } from "react";
import {
  adjustCreditsAction,
  forceUserPlanAction,
  getUserLogsAction,
  resetCreditsAction,
  restoreUserAction,
  scheduleUserDeletionAction,
  setUserPasswordAction,
  setUserRoleAction,
  updateUserAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type UserInfo = {
  id: string;
  name: string;
  email: string;
  role: string;
  creditBalance: string;
  createdAt: string;
  subStatus: string | null;
  subPlan: string | null;
  subPlanId: string | null;
  deletionScheduledFor: string | null;
  canRestore: boolean;
};

type Labels = {
  makeAdmin: string;
  adjustCredits: string;
  resetCredits: string;
  none: string;
  editUser: string;
  saveUser: string;
  cancel: string;
  deleteUser: string;
  deleteUserConfirm: string;
  deletionScheduled: string;
  deletionExpired: string;
  restoreUser: string;
  setPassword: string;
  setPasswordPrompt: string;
  setPasswordDone: string;
};

type UserLogs = {
  sessions: { ipAddress: string; userAgent: string; createdAt: string }[];
  usage: { id: string; modelId: string; source: string; tokens: number; creditsCharged: string; createdAt: string }[];
  transactions: { id: string; amount: string; type: string; description: string; createdAt: string }[];
};

export function UserRow({
  user,
  plans,
  labels,
  presentation,
}: {
  user: UserInfo;
  plans: { id: string; name: string }[];
  labels: Labels;
  presentation: "table" | "card";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [logs, setLogs] = useState<UserLogs | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const isDeactivated = Boolean(user.deletionScheduledFor);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      router.refresh();
      return true;
    } catch (error) {
      alert(error instanceof Error ? error.message : "Une erreur est survenue.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function toggleLogs() {
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
    if (!logs) {
      setLoadingLogs(true);
      try {
        setLogs(await getUserLogsAction(user.id));
      } catch {
        alert("Erreur de chargement des logs");
      } finally {
        setLoadingLogs(false);
      }
    }
  }

  async function saveUser() {
    const saved = await run(() => updateUserAction({ userId: user.id, name, email }));
    if (saved) setEditing(false);
  }

  function cancelEdit() {
    setName(user.name);
    setEmail(user.email);
    setEditing(false);
  }

  const roleBadge = (
    <span className={`nb-tag text-xs ${user.role === "admin" ? "bg-green" : "bg-card"}`}>
      {user.role}
    </span>
  );

  const lifecycle = isDeactivated ? (
    <span className="nb-tag bg-pink mt-1 inline-block text-[10px]">
      {user.canRestore
        ? labels.deletionScheduled.replace("{date}", user.deletionScheduledFor!)
        : labels.deletionExpired}
    </span>
  ) : null;

  const actions = (
    <>
      <button disabled={busy} onClick={toggleLogs} className="text-xs font-bold underline decoration-2 hover:bg-blue disabled:opacity-50">
        {expanded ? "Masquer les logs" : "Logs"}
      </button>
      {!isDeactivated && (
        <>
          <button disabled={busy} onClick={() => setEditing((value) => !value)} className="text-xs font-bold underline decoration-2 hover:bg-blue disabled:opacity-50">
            {editing ? labels.cancel : labels.editUser}
          </button>
          {user.role !== "admin" && (
            <button disabled={busy} onClick={() => run(() => setUserRoleAction(user.id, "admin"))} className="text-xs font-bold underline decoration-2 hover:bg-green disabled:opacity-50">
              {labels.makeAdmin}
            </button>
          )}
          <button
            disabled={busy}
            onClick={async () => {
              const password = window.prompt(
                labels.setPasswordPrompt.replace("{name}", user.name),
                "",
              );
              if (password === null) return;
              if (await run(() => setUserPasswordAction(user.id, password))) {
                alert(labels.setPasswordDone);
              }
            }}
            className="text-xs font-bold underline decoration-2 hover:bg-yellow disabled:opacity-50"
          >
            {labels.setPassword}
          </button>
          <button
            disabled={busy}
            onClick={() => {
              const raw = window.prompt(`${labels.adjustCredits} (+/-)`, "10");
              if (raw === null) return;
              const amount = Number(raw);
              if (!Number.isFinite(amount) || amount === 0) return;
              run(() => adjustCreditsAction(user.id, amount));
            }}
            className="text-xs font-bold underline decoration-2 hover:bg-yellow disabled:opacity-50"
          >
            {labels.adjustCredits}
          </button>
          {Number(user.creditBalance) !== 0 && (
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Remettre le solde de ${user.name} à 0 ?`)) run(() => resetCreditsAction(user.id));
              }}
              className="text-xs font-bold underline decoration-2 hover:bg-pink disabled:opacity-50"
            >
              {labels.resetCredits}
            </button>
          )}
          {user.role !== "admin" && (
            <button
              disabled={busy}
              onClick={() => {
                if (window.confirm(labels.deleteUserConfirm)) run(() => scheduleUserDeletionAction(user.id));
              }}
              className="text-xs font-bold underline decoration-2 hover:bg-pink disabled:opacity-50"
            >
              {labels.deleteUser}
            </button>
          )}
        </>
      )}
      {isDeactivated && user.canRestore && (
        <button disabled={busy} onClick={() => run(() => restoreUserAction(user.id))} className="text-xs font-bold underline decoration-2 hover:bg-green disabled:opacity-50">
          {labels.restoreUser}
        </button>
      )}
    </>
  );

  const editor = (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void saveUser();
      }}
      className="nb-flat bg-paper p-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
    >
      <label className="text-xs font-bold">
        Nom
        <input disabled={busy} value={name} onChange={(event) => setName(event.target.value)} className="nb-input mt-1 w-full bg-card" maxLength={100} required />
      </label>
      <label className="text-xs font-bold">
        E-mail
        <input disabled={busy} value={email} onChange={(event) => setEmail(event.target.value)} className="nb-input mt-1 w-full bg-card" type="email" required />
      </label>
      <div className="flex gap-2">
        <button disabled={busy} type="submit" className="nb-btn bg-green text-xs">{labels.saveUser}</button>
        <button disabled={busy} type="button" onClick={cancelEdit} className="nb-btn text-xs">{labels.cancel}</button>
      </div>
    </form>
  );

  const logsContent = loadingLogs ? (
    <div className="text-center font-bold py-4">Chargement des logs…</div>
  ) : logs ? (
    <div className="grid gap-3 md:grid-cols-3">
      <LogPanel title={`🔑 Connexions / IPs (${logs.sessions.length})`} empty="Aucune session active.">
        {logs.sessions.map((entry, index) => (
          <div key={index} className="border-b border-ink/10 pb-1 last:border-0 text-[11px]">
            <p className="font-bold">{entry.ipAddress}</p>
            <p className="text-[10px] text-muted truncate" title={entry.userAgent}>{entry.userAgent}</p>
            <p className="text-[9px] text-muted">{new Date(entry.createdAt).toLocaleString()}</p>
          </div>
        ))}
      </LogPanel>
      <LogPanel title={`🤖 Requêtes IA (${logs.usage.length})`} empty="Aucune requête.">
        {logs.usage.map((entry) => (
          <div key={entry.id} className="border-b border-ink/10 pb-1 last:border-0 text-[11px]">
            <p className="font-bold">{entry.modelId}</p>
            <p className="text-[10px] text-muted">{entry.tokens} tokens · {entry.creditsCharged} cr.</p>
            <p className="text-[9px] text-muted">{new Date(entry.createdAt).toLocaleString()}</p>
          </div>
        ))}
      </LogPanel>
      <LogPanel title={`💳 Crédits / mouvements (${logs.transactions.length})`} empty="Aucune transaction.">
        {logs.transactions.map((entry) => (
          <div key={entry.id} className="border-b border-ink/10 pb-1 last:border-0 text-[11px]">
            <p className={Number(entry.amount) > 0 ? "font-bold text-green" : "font-bold text-pink"}>{Number(entry.amount) > 0 ? "+" : ""}{entry.amount} cr.</p>
            <p className="text-[10px] text-muted">{entry.description}</p>
            <p className="text-[9px] text-muted">{new Date(entry.createdAt).toLocaleString()}</p>
          </div>
        ))}
      </LogPanel>
    </div>
  ) : null;

  if (presentation === "table") {
    return (
      <>
      <tr className={`border-b border-ink/20 ${isDeactivated ? "bg-pink/20" : ""}`}>
        <td className="py-2">
          <p className="font-bold">{user.name}</p>
          <p className="text-xs text-muted font-medium">{user.email} — {user.createdAt}</p>
          {lifecycle}
        </td>
        <td className="py-2">{roleBadge}</td>
        <td className="py-2">
          <select
            disabled={busy || isDeactivated}
            value={user.subPlanId || ""}
            onChange={(event) => {
              const planId = event.target.value || null;
              if (window.confirm(`Changer le plan de ${user.name} de force ?`)) run(() => forceUserPlanAction(user.id, planId));
            }}
            className="nb-input py-1 text-xs font-bold bg-card cursor-pointer disabled:opacity-50"
          >
            <option value="">{labels.none}</option>
            {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select>
          {user.subStatus && user.subStatus !== "active" && <span className="ml-2 text-[10px] uppercase font-bold text-pink">({user.subStatus})</span>}
        </td>
        <td className="py-2 text-right font-mono font-bold tabular-nums">{user.creditBalance}</td>
        <td className="py-2 text-right space-x-2 whitespace-nowrap">{actions}</td>
      </tr>
      {editing && !isDeactivated && <tr className="bg-paper border-b border-ink/20"><td colSpan={5} className="p-3">{editor}</td></tr>}
      {expanded && <tr className="bg-paper border-b border-ink/20"><td colSpan={5} className="p-4">{logsContent}</td></tr>}
      </>
    );
  }

  return (
      <div className={`nb-card p-4 sm:hidden space-y-3 ${isDeactivated ? "bg-pink/20" : ""}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><p className="font-bold text-sm truncate">{user.name}</p><p className="text-xs text-muted font-medium truncate">{user.email}</p>{lifecycle}</div>
          {roleBadge}
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-muted font-medium">{user.createdAt}</span>
          <select disabled={busy || isDeactivated} value={user.subPlanId || ""} onChange={(event) => {
            const planId = event.target.value || null;
            if (window.confirm(`Changer le plan de ${user.name} de force ?`)) run(() => forceUserPlanAction(user.id, planId));
          }} className="nb-input py-0.5 px-1.5 text-[11px] font-bold bg-card cursor-pointer disabled:opacity-50">
            <option value="">{labels.none}</option>
            {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold">{user.creditBalance} crédits</span><div className="flex flex-wrap justify-end gap-x-3 gap-y-2">{actions}</div></div>
        {editing && !isDeactivated && editor}
        {expanded && <div className="pt-3 border-t border-ink/20">{logsContent}</div>}
      </div>
  );
}

function LogPanel({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const entries = Array.isArray(children) ? children : [children];
  return (
    <div className="nb-flat bg-card p-3 space-y-2">
      <h4 className="font-black text-sm border-b border-ink pb-1">{title}</h4>
      {entries.length === 0 ? <p className="text-muted text-xs">{empty}</p> : <div className="space-y-2 max-h-60 overflow-y-auto font-mono">{children}</div>}
    </div>
  );
}

"use client";

import { useState } from "react";
import { adjustCreditsAction, resetCreditsAction, setUserRoleAction, getUserLogsAction, forceUserPlanAction } from "@/lib/actions";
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
};

export function UserRow({
  user,
  plans,
  labels,
}: {
  user: UserInfo;
  plans: { id: string; name: string }[];
  labels: { makeAdmin: string; adjustCredits: string; resetCredits: string; none: string };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [logs, setLogs] = useState<{
    sessions: { ipAddress: string; userAgent: string; createdAt: string }[];
    usage: { id: string; modelId: string; source: string; tokens: number; creditsCharged: string; createdAt: string }[];
    transactions: { id: string; amount: string; type: string; description: string; createdAt: string }[];
  } | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(false);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      router.refresh();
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
        const res = await getUserLogsAction(user.id);
        setLogs(res);
      } catch (err) {
        alert("Erreur de chargement des logs");
      } finally {
        setLoadingLogs(false);
      }
    }
  }



  const roleBadge = (
    <span
      className={`nb-tag text-xs ${
        user.role === "admin" ? "bg-green" : "bg-card"
      }`}
    >
      {user.role}
    </span>
  );

  return (
    <>
      {/* Desktop: table row */}
      <tr className="border-b border-ink/20 hidden sm:table-row">
        <td className="py-2">
          <p className="font-bold">{user.name}</p>
          <p className="text-xs text-muted font-medium">
            {user.email} — {user.createdAt}
          </p>
        </td>
        <td className="py-2">{roleBadge}</td>
        <td className="py-2">
          <select
            disabled={busy}
            value={user.subPlanId || ""}
            onChange={(e) => {
              const val = e.target.value || null;
              if (window.confirm(`Changer le plan de ${user.name} de force ?`)) {
                run(() => forceUserPlanAction(user.id, val));
              }
            }}
            className="nb-input py-1 text-xs font-bold bg-card cursor-pointer"
          >
            <option value="">{labels.none}</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {user.subStatus && user.subStatus !== "active" && (
            <span className="ml-2 text-[10px] uppercase font-bold text-pink">
              ({user.subStatus})
            </span>
          )}
        </td>
        <td className="py-2 text-right font-mono font-bold tabular-nums">
          {user.creditBalance}
        </td>
        <td className="py-2 text-right space-x-2 whitespace-nowrap">
          <button
            disabled={busy}
            onClick={toggleLogs}
            className="text-xs font-bold underline decoration-2 hover:bg-blue disabled:opacity-50"
          >
            {expanded ? "Masquer Logs" : "Logs"}
          </button>
          {user.role !== "admin" && (
            <button
              disabled={busy}
              onClick={() => run(() => setUserRoleAction(user.id, "admin"))}
              className="text-xs font-bold underline decoration-2 hover:bg-green disabled:opacity-50"
            >
              {labels.makeAdmin}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              const raw = window.prompt(
                `${labels.adjustCredits} (+/-)`,
                "10",
              );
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
                if (window.confirm(`Remettre le solde de ${user.name} à 0 ?`)) {
                  run(() => resetCreditsAction(user.id));
                }
              }}
              className="text-xs font-bold underline decoration-2 hover:bg-pink disabled:opacity-50"
            >
              {labels.resetCredits}
            </button>
          )}
        </td>
      </tr>
      {expanded && (
        <tr className="bg-paper border-b border-ink/20 hidden sm:table-row">
          <td colSpan={5} className="p-4">
            {loadingLogs ? (
              <div className="text-center font-bold py-4">Chargement des logs…</div>
            ) : logs ? (
              <div className="grid grid-cols-3 gap-4">
                {/* Column 1: Sessions */}
                <div className="nb-flat bg-card p-3 space-y-2">
                  <h4 className="font-black text-sm border-b border-ink pb-1 mb-2">
                    🔑 Connexions / IPs ({logs.sessions.length})
                  </h4>
                  {logs.sessions.length === 0 ? (
                    <p className="text-muted text-xs">Aucune session active.</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto font-mono">
                      {logs.sessions.map((s, idx) => (
                        <div key={idx} className="border-b border-ink/10 pb-1 last:border-0 text-[11px]">
                          <p className="font-bold text-ink">{s.ipAddress}</p>
                          <p className="text-[10px] text-muted truncate" title={s.userAgent}>
                            {s.userAgent}
                          </p>
                          <p className="text-[9px] text-muted-ink">
                            {new Date(s.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Column 2: Usage */}
                <div className="nb-flat bg-card p-3 space-y-2">
                  <h4 className="font-black text-sm border-b border-ink pb-1 mb-2">
                    🤖 Requêtes IA ({logs.usage.length})
                  </h4>
                  {logs.usage.length === 0 ? (
                    <p className="text-muted text-xs">Aucune requête.</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto font-mono">
                      {logs.usage.map((u) => (
                        <div key={u.id} className="border-b border-ink/10 pb-1 last:border-0 text-[11px]">
                          <p className="font-bold text-ink">
                            <span className="nb-tag bg-yellow text-[9px] mr-1 px-1 py-0">{u.source}</span>
                            {u.modelId}
                          </p>
                          <p className="text-[10px] text-muted">
                            {u.tokens} tokens · {u.creditsCharged} cr.
                          </p>
                          <p className="text-[9px] text-muted-ink">
                            {new Date(u.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Column 3: Transactions */}
                <div className="nb-flat bg-card p-3 space-y-2">
                  <h4 className="font-black text-sm border-b border-ink pb-1 mb-2">
                    💳 Crédits / Mouvements ({logs.transactions.length})
                  </h4>
                  {logs.transactions.length === 0 ? (
                    <p className="text-muted text-xs">Aucune transaction.</p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto font-mono">
                      {logs.transactions.map((t) => (
                        <div key={t.id} className="border-b border-ink/10 pb-1 last:border-0 text-[11px]">
                          <p className={`font-bold ${Number(t.amount) > 0 ? "text-green" : "text-pink"}`}>
                            {Number(t.amount) > 0 ? "+" : ""}{t.amount} cr.
                          </p>
                          <p className="text-[10px] text-muted">
                            <span className="font-bold">[{t.type}]</span> {t.description}
                          </p>
                          <p className="text-[9px] text-muted-ink">
                            {new Date(t.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </td>
        </tr>
      )}

      {/* Mobile: card */}
      <div className="nb-card p-4 sm:hidden space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-bold text-sm truncate">{user.name}</p>
            <p className="text-xs text-muted font-medium truncate">
              {user.email}
            </p>
          </div>
          {roleBadge}
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-muted font-medium">{user.createdAt}</span>
          <select
            disabled={busy}
            value={user.subPlanId || ""}
            onChange={(e) => {
              const val = e.target.value || null;
              if (window.confirm(`Changer le plan de ${user.name} de force ?`)) {
                run(() => forceUserPlanAction(user.id, val));
              }
            }}
            className="nb-input py-0.5 px-1.5 text-[11px] font-bold bg-card cursor-pointer"
          >
            <option value="">{labels.none}</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold">
            {user.creditBalance} crédits
          </span>
          <div className="flex gap-2">
            <button
              disabled={busy}
              onClick={toggleLogs}
              className="nb-btn bg-blue py-1 px-2 text-xs"
            >
              {expanded ? "Masquer" : "Logs"}
            </button>
            {user.role !== "admin" && (
              <button
                disabled={busy}
                onClick={() =>
                  run(() => setUserRoleAction(user.id, "admin"))
                }
                className="nb-btn bg-green py-1 px-2 text-xs"
              >
                {labels.makeAdmin}
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => {
                const raw = window.prompt(
                  `${labels.adjustCredits} (+/-)`,
                  "10",
                );
                if (raw === null) return;
                const amount = Number(raw);
                if (!Number.isFinite(amount) || amount === 0) return;
                run(() => adjustCreditsAction(user.id, amount));
              }}
              className="nb-btn bg-yellow py-1 px-2 text-xs"
            >
              {labels.adjustCredits}
            </button>
            {Number(user.creditBalance) !== 0 && (
              <button
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`Remettre le solde de ${user.name} à 0 ?`)) {
                    run(() => resetCreditsAction(user.id));
                  }
                }}
                className="nb-btn bg-pink py-1 px-2 text-xs"
              >
                {labels.resetCredits}
              </button>
            )}
          </div>
        </div>
        {expanded && (
          <div className="pt-3 border-t border-ink/20 space-y-4">
            {loadingLogs ? (
              <div className="text-center font-bold py-2 text-xs">Chargement des logs…</div>
            ) : logs ? (
              <div className="space-y-3 text-xs">
                {/* Sessions */}
                <div className="nb-flat bg-card p-2 space-y-1">
                  <h4 className="font-black border-b border-ink pb-0.5 mb-1.5">
                    🔑 Connexions / IPs
                  </h4>
                  {logs.sessions.length === 0 ? (
                    <p className="text-muted">Aucune session.</p>
                  ) : (
                    <div className="space-y-1 font-mono">
                      {logs.sessions.slice(0, 3).map((s, idx) => (
                        <div key={idx} className="text-[10px]">
                          <span className="font-bold">{s.ipAddress}</span> · {new Date(s.createdAt).toLocaleDateString()}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Usage */}
                <div className="nb-flat bg-card p-2 space-y-1">
                  <h4 className="font-black border-b border-ink pb-0.5 mb-1.5">
                    🤖 Dernières requêtes
                  </h4>
                  {logs.usage.length === 0 ? (
                    <p className="text-muted">Aucune requête.</p>
                  ) : (
                    <div className="space-y-1 font-mono">
                      {logs.usage.slice(0, 3).map((u) => (
                        <div key={u.id} className="text-[10px]">
                          {u.modelId} ({u.tokens}t) · {new Date(u.createdAt).toLocaleDateString()}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Transactions */}
                <div className="nb-flat bg-card p-2 space-y-1">
                  <h4 className="font-black border-b border-ink pb-0.5 mb-1.5">
                    💳 Derniers crédits
                  </h4>
                  {logs.transactions.length === 0 ? (
                    <p className="text-muted">Aucun mouvement.</p>
                  ) : (
                    <div className="space-y-1 font-mono">
                      {logs.transactions.slice(0, 3).map((t) => (
                        <div key={t.id} className="text-[10px] flex justify-between">
                          <span>{t.description}</span>
                          <span className={Number(t.amount) > 0 ? "text-green" : "text-pink"}>
                            {Number(t.amount) > 0 ? "+" : ""}{t.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}

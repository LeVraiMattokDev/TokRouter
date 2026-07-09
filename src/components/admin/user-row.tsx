"use client";

import { useState } from "react";
import { adjustCreditsAction, setUserRoleAction } from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type UserInfo = {
  id: string;
  name: string;
  email: string;
  role: string;
  creditBalance: string;
  createdAt: string;
};

export function UserRow({
  user,
  labels,
}: {
  user: UserInfo;
  labels: { makeAdmin: string; adjustCredits: string };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr className="border-b border-ink/20">
      <td className="py-2">
        <p className="font-bold">{user.name}</p>
        <p className="text-xs text-muted font-medium">
          {user.email} — {user.createdAt}
        </p>
      </td>
      <td className="py-2">
        <span
          className={`nb-tag text-xs ${user.role === "admin" ? "bg-green" : "bg-card"}`}
        >
          {user.role}
        </span>
      </td>
      <td className="py-2 text-right font-mono font-bold">
        {user.creditBalance}
      </td>
      <td className="py-2 text-right space-x-2 whitespace-nowrap">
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
      </td>
    </tr>
  );
}

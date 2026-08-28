"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

type Labels = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  changePassword: string;
  passwordChanged: string;
  passwordTooShort: string;
  passwordMismatch: string;
  passwordCurrentInvalid: string;
  genericError: string;
};

/**
 * Changement de mot de passe en self-service. Passe par Better Auth
 * (`/change-password`), qui revérifie le mot de passe actuel côté serveur :
 * la validation ci-dessous n'est qu'un garde-fou d'interface.
 *
 * `revokeOtherSessions` est toujours activé : un changement de mot de passe
 * sert précisément à couper un accès qu'on ne contrôle plus.
 */
export function ChangePasswordForm({ labels }: { labels: Labels }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setDone(false);

    if (newPassword.length < 8) {
      setError(labels.passwordTooShort);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(labels.passwordMismatch);
      return;
    }

    setBusy(true);
    const { error: changeError } = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
    setBusy(false);

    if (changeError) {
      // Better Auth répond 400 quand le mot de passe actuel est faux : c'est
      // le seul cas qu'on sait nommer précisément.
      setError(changeError.status === 400 ? labels.passwordCurrentInvalid : labels.genericError);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setDone(true);
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-3 sm:items-end">
      <label className="text-xs font-bold uppercase">
        {labels.currentPassword}
        <input
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          className="nb-input mt-1 w-full"
        />
      </label>
      <label className="text-xs font-bold uppercase">
        {labels.newPassword}
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          className="nb-input mt-1 w-full"
        />
      </label>
      <label className="text-xs font-bold uppercase">
        {labels.confirmPassword}
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          className="nb-input mt-1 w-full"
        />
      </label>
      <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy || !currentPassword || !newPassword}
          className="nb-btn bg-blue disabled:opacity-50"
        >
          {busy ? "…" : labels.changePassword}
        </button>
        {error && <span className="nb-tag bg-pink text-xs">{error}</span>}
        {done && <span className="nb-tag bg-green text-xs">{labels.passwordChanged}</span>}
      </div>
    </form>
  );
}

"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link, useRouter } from "@/i18n/navigation";

function ResetPasswordForm() {
  const t = useTranslations("auth");
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t("passwordTooShort"));
      return;
    }
    if (password !== confirmPassword) {
      setError(t("passwordMismatch"));
      return;
    }
    setLoading(true);
    const { error: resetError } = await authClient.resetPassword({
      newPassword: password,
      token,
    });
    setLoading(false);
    if (resetError) {
      setError(t("resetPasswordInvalidToken"));
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/login"), 2000);
  }

  if (!token) {
    return (
        <p role="alert" className="nb-flat bg-pink text-sm font-bold text-center px-3 py-3">
        {t("resetPasswordInvalidToken")}
      </p>
    );
  }

  if (done) {
    return (
      <p role="status" aria-live="polite" className="nb-flat bg-green text-sm font-bold text-center px-3 py-3">
        {t("resetPasswordSuccess")}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <p role="alert" className="nb-flat bg-pink text-sm font-bold text-center px-3 py-2">
          {error}
        </p>
      )}
      <div>
        <label htmlFor="reset-password" className="block text-xs font-bold uppercase mb-1">
          {t("newPassword")}
        </label>
        <input
          id="reset-password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="nb-input w-full"
        />
      </div>
      <div>
        <label htmlFor="reset-password-confirmation" className="block text-xs font-bold uppercase mb-1">
          {t("confirmPassword")}
        </label>
        <input
          id="reset-password-confirmation"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="nb-input w-full"
        />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="nb-btn bg-blue w-full disabled:opacity-50"
      >
        {loading ? "…" : t("resetPasswordButton")}
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  const t = useTranslations("auth");
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-black text-center">
          {t("resetPasswordTitle")}
        </h1>
        <Suspense fallback={<p className="text-center text-sm font-medium">…</p>}>
          <ResetPasswordForm />
        </Suspense>
        <p className="text-sm text-center font-medium">
          <Link href="/login" className="font-bold underline decoration-2 hover:bg-yellow">
            {t("backToLogin")}
          </Link>
        </p>
      </div>
    </div>
  );
}

"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link, useRouter } from "@/i18n/navigation";
import { PasswordField } from "@/components/password-field";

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
    // Sans ce `try`, un rejet réseau laissait le bouton figé sur son libellé
    // de chargement, sans message — la personne ne pouvait ni réessayer ni
    // comprendre, alors que son jeton de réinitialisation expire.
    try {
      const { error: resetError } = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (resetError) {
        setError(t("resetPasswordInvalidToken"));
        return;
      }
      setDone(true);
      setTimeout(() => router.push("/login"), 2000);
    } catch {
      setError(t("connectionError"));
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
        <p role="alert" className="notice notice-danger">
        {t("resetPasswordInvalidToken")}
      </p>
    );
  }

  if (done) {
    return (
      <p role="status" aria-live="polite" className="nb-flat bg-green text-sm font-medium text-center px-3 py-3">
        {t("resetPasswordSuccess")}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <p role="alert" className="notice notice-danger">
          {error}
        </p>
      )}
      <PasswordField id="reset-password" label={t("newPassword")} value={password} onChange={setPassword} autoComplete="new-password" showLabel={t("showPassword")} hideLabel={t("hidePassword")} help={t("passwordRequirements")} />
      <PasswordField id="reset-password-confirmation" label={t("confirmPassword")} value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" showLabel={t("showPassword")} hideLabel={t("hidePassword")} />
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
    <div className="auth-shell flex items-center justify-center px-4">
      <div className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-semibold text-center">
          {t("resetPasswordTitle")}
        </h1>
        <Suspense fallback={<p className="text-center text-sm font-medium">…</p>}>
          <ResetPasswordForm />
        </Suspense>
        <p className="text-sm text-center font-medium">
          <Link href="/login" className="font-medium underline decoration-2 hover:bg-yellow">
            {t("backToLogin")}
          </Link>
        </p>
      </div>
    </div>
  );
}

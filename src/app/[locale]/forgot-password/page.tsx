"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link } from "@/i18n/navigation";

export default function ForgotPasswordPage() {
  const t = useTranslations("auth");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    // L'écran de confirmation reste volontairement identique en cas d'échec :
    // dire « cette adresse n'existe pas » transformerait ce formulaire en
    // oracle permettant d'énumérer les comptes. Seul le bouton doit se
    // débloquer, ce que le `finally` garantit même si l'appel rejette.
    try {
      await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: "/reset-password",
      });
    } catch {
      // Ignoré volontairement : voir ci-dessus.
    } finally {
      setLoading(false);
      setSent(true);
    }
  }

  return (
    <div className="auth-shell flex items-center justify-center px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-semibold text-center">
          {t("forgotPasswordTitle")}
        </h1>
        {sent ? (
          <p role="status" aria-live="polite" className="nb-flat bg-green text-sm font-medium text-center px-3 py-3">
            {t("forgotPasswordSuccess")}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted font-medium text-center">
              {t("forgotPasswordDesc")}
            </p>
            <div>
              <label htmlFor="forgot-email" className="auth-label">
                {t("email")}
              </label>
              <input
                id="forgot-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="nb-input w-full"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !email.trim()}
              className="nb-btn bg-blue w-full disabled:opacity-50"
            >
              {loading ? "…" : t("forgotPasswordButton")}
            </button>
          </>
        )}
        <p className="text-sm text-center font-medium">
          <Link href="/login" className="font-medium underline decoration-2 hover:bg-yellow">
            {t("backToLogin")}
          </Link>
        </p>
      </form>
    </div>
  );
}

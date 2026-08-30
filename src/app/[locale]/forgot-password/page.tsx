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
    await authClient.requestPasswordReset({
      email: email.trim(),
      redirectTo: "/reset-password",
    });
    setLoading(false);
    setSent(true);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-black text-center">
          {t("forgotPasswordTitle")}
        </h1>
        {sent ? (
          <p role="status" aria-live="polite" className="nb-flat bg-green text-sm font-bold text-center px-3 py-3">
            {t("forgotPasswordSuccess")}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted font-medium text-center">
              {t("forgotPasswordDesc")}
            </p>
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-bold uppercase mb-1">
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
          <Link href="/login" className="font-bold underline decoration-2 hover:bg-yellow">
            {t("backToLogin")}
          </Link>
        </p>
      </form>
    </div>
  );
}

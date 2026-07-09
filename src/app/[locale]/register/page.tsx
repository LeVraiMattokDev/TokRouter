"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link, useRouter } from "@/i18n/navigation";

export default function RegisterPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget as HTMLFormElement);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    setLoading(true);
    setError(null);
    const { error } = await authClient.signUp.email({ name, email, password });
    setLoading(false);
    if (error) {
      setError(error.message ?? t("registerError"));
      return;
    }
    // Abonnement obligatoire : direction la page des plans
    router.push("/subscribe");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-black text-center">{t("registerTitle")}</h1>
        {error && (
          <p className="nb-flat bg-pink text-sm font-bold text-center px-3 py-2">
            {error}
          </p>
        )}
        <div>
          <label className="block text-xs font-bold uppercase mb-1">
            {t("name")}
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            autoComplete="name"
            className="nb-input w-full"
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase mb-1">
            {t("email")}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="nb-input w-full"
          />
        </div>
        <div>
          <label className="block text-xs font-bold uppercase mb-1">
            {t("password")}
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className="nb-input w-full"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="nb-btn bg-yellow w-full disabled:opacity-50"
        >
          {loading ? "…" : t("registerButton")}
        </button>
        <p className="text-sm text-center font-medium">
          {t("haveAccount")}{" "}
          <Link href="/login" className="font-bold underline decoration-2 hover:bg-yellow">
            {t("loginTitle")}
          </Link>
        </p>
      </form>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link, useRouter } from "@/i18n/navigation";

type FieldErrors = { email?: string; password?: string };

function validate(email: string, password: string, t: ReturnType<typeof useTranslations<"auth">>): FieldErrors {
  const errs: FieldErrors = {};
  if (!email.trim() || !email.includes("@")) errs.email = t("emailInvalid");
  if (!password) errs.password = t("passwordTooShort");
  return errs;
}

export default function LoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleBlur() {
    setErrors(validate(email, password, t));
  }

  function handleChange(field: "email" | "password", value: string) {
    if (field === "email") setEmail(value);
    else setPassword(value);
    // Re-validate si une erreur existe déjà pour ce champ
    setErrors((prev) => {
      const next = { ...prev };
      const e = validate(
        field === "email" ? value : email,
        field === "password" ? value : password,
        t,
      );
      if (e.email) next.email = e.email; else delete next.email;
      if (e.password) next.password = e.password; else delete next.password;
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate(email, password, t);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    setServerError(null);
    const { error } = await authClient.signIn.email({ email: email.trim(), password });
    setLoading(false);
    if (error) {
      setServerError(t("invalidCredentials"));
      return;
    }
    router.push("/chat");
    router.refresh();
  }

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <div className="auth-shell flex items-center justify-center px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-black text-center">{t("loginTitle")}</h1>
        {serverError && (
          <p role="alert" className="nb-flat bg-pink text-sm font-bold text-center px-3 py-2">
            {serverError}
          </p>
        )}
        <div>
          <label htmlFor="login-email" className="block text-xs font-bold uppercase mb-1">
            {t("email")}
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => handleChange("email", e.target.value)}
            onBlur={handleBlur}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            className={`nb-input w-full ${errors.email ? "border-red bg-pink/20" : ""}`}
          />
          {errors.email && (
            <p id="login-email-error" className="text-xs font-bold text-red mt-1">{errors.email}</p>
          )}
        </div>
        <div>
          <label htmlFor="login-password" className="block text-xs font-bold uppercase mb-1">
            {t("password")}
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => handleChange("password", e.target.value)}
            onBlur={handleBlur}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "login-password-error" : undefined}
            className={`nb-input w-full ${errors.password ? "border-red bg-pink/20" : ""}`}
          />
          {errors.password && (
            <p id="login-password-error" className="text-xs font-bold text-red mt-1">{errors.password}</p>
          )}
          <Link
            href="/forgot-password"
            className="block text-right text-xs font-bold underline decoration-2 hover:bg-yellow mt-1 w-fit ml-auto"
          >
            {t("forgotPassword")}
          </Link>
        </div>
        <button
          type="submit"
          disabled={loading || hasErrors}
          className="nb-btn bg-blue w-full disabled:opacity-50"
        >
          {loading ? "…" : t("loginButton")}
        </button>
        <p className="text-sm text-center font-medium">
          {t("noAccount")}{" "}
          <Link href="/register" className="font-bold underline decoration-2 hover:bg-yellow">
            {t("registerTitle")}
          </Link>
        </p>
      </form>
    </div>
  );
}

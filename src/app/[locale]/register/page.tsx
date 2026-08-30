"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link, useRouter } from "@/i18n/navigation";

type FieldErrors = { name?: string; email?: string; password?: string };

function validate(
  name: string,
  email: string,
  password: string,
  t: ReturnType<typeof useTranslations<"auth">>,
): FieldErrors {
  const errs: FieldErrors = {};
  if (!name.trim()) errs.name = t("nameRequired");
  if (!email.trim() || !email.includes("@")) errs.email = t("emailInvalid");
  if (password.length < 8) errs.password = t("passwordTooShort");
  return errs;
}

export default function RegisterPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleBlur() {
    setErrors(validate(name, email, password, t));
  }

  function handleChange(field: "name" | "email" | "password", value: string) {
    if (field === "name") setName(value);
    else if (field === "email") setEmail(value);
    else setPassword(value);
    setErrors((prev) => {
      const next = { ...prev };
      const e = validate(
        field === "name" ? value : name,
        field === "email" ? value : email,
        field === "password" ? value : password,
        t,
      );
      if (e.name) next.name = e.name; else delete next.name;
      if (e.email) next.email = e.email; else delete next.email;
      if (e.password) next.password = e.password; else delete next.password;
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate(name, email, password, t);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    setServerError(null);
    const { error } = await authClient.signUp.email({
      name: name.trim(),
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (error) {
      setServerError(error.message ?? t("registerError"));
      return;
    }
    router.push("/pricing");
    router.refresh();
  }

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <div className="auth-shell flex items-center justify-center px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-black text-center">{t("registerTitle")}</h1>
        {serverError && (
          <p role="alert" className="nb-flat bg-pink text-sm font-bold text-center px-3 py-2">
            {serverError}
          </p>
        )}
        <div>
          <label htmlFor="register-name" className="block text-xs font-bold uppercase mb-1">
            {t("name")}
          </label>
          <input
            id="register-name"
            name="name"
            type="text"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => handleChange("name", e.target.value)}
            onBlur={handleBlur}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "register-name-error" : undefined}
            className={`nb-input w-full ${errors.name ? "border-red bg-pink/20" : ""}`}
          />
          {errors.name && (
            <p id="register-name-error" className="text-xs font-bold text-red mt-1">{errors.name}</p>
          )}
        </div>
        <div>
          <label htmlFor="register-email" className="block text-xs font-bold uppercase mb-1">
            {t("email")}
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => handleChange("email", e.target.value)}
            onBlur={handleBlur}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "register-email-error" : undefined}
            className={`nb-input w-full ${errors.email ? "border-red bg-pink/20" : ""}`}
          />
          {errors.email && (
            <p id="register-email-error" className="text-xs font-bold text-red mt-1">{errors.email}</p>
          )}
        </div>
        <div>
          <label htmlFor="register-password" className="block text-xs font-bold uppercase mb-1">
            {t("password")}
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(e) => handleChange("password", e.target.value)}
            onBlur={handleBlur}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "register-password-error" : undefined}
            className={`nb-input w-full ${errors.password ? "border-red bg-pink/20" : ""}`}
          />
          {errors.password && (
            <p id="register-password-error" className="text-xs font-bold text-red mt-1">{errors.password}</p>
          )}
        </div>
        <button
          type="submit"
          disabled={loading || hasErrors}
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

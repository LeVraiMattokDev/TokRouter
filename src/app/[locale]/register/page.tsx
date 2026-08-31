"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link, useRouter } from "@/i18n/navigation";
import { PasswordField } from "@/components/password-field";
import { VerifyEmailNotice } from "@/components/verify-email-notice";
import { safeNext } from "@/lib/safe-redirect";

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
  const locale = useLocale();
  const router = useRouter();
  const nextAfterRegister = safeNext(useSearchParams().get("next"));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [awaitingVerification, setAwaitingVerification] = useState(false);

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
    // Voir la page de connexion : sans ce `try`, un rejet réseau figeait le
    // bouton sur son libellé de chargement sans jamais afficher d'erreur.
    try {
      const { error } = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      if (error) {
        // `error.message` vient de Better Auth et n'est pas traduit : l'afficher
        // tel quel mettait une phrase anglaise sur le site français. On ne le
        // garde que pour un conflit d'adresse, le seul cas où il apprend
        // quelque chose que notre message générique ne dit pas.
        setServerError(error.status === 422 ? t("emailAlreadyUsed") : t("registerError"));
        return;
      }

      // Quand la confirmation d'adresse est exigée, l'inscription réussit mais
      // n'ouvre pas de session. Interroger la session plutôt qu'un drapeau
      // d'environnement garde ce code juste dans les deux configurations, avec
      // ou sans SMTP.
      const { data: session } = await authClient.getSession();
      if (!session) {
        setAwaitingVerification(true);
        return;
      }
      router.push(nextAfterRegister);
      router.refresh();
    } catch {
      setServerError(t("connectionError"));
    } finally {
      setLoading(false);
    }
  }

  const hasErrors = Object.keys(errors).length > 0;

  if (awaitingVerification) return <VerifyEmailNotice email={email.trim()} />;

  return (
    <div className="auth-shell flex items-center justify-center px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm nb-card p-8 space-y-4">
        <h1 className="text-2xl font-semibold text-center">{t("registerTitle")}</h1>
        {serverError && (
          <p role="alert" className="notice notice-danger">
            {serverError}
          </p>
        )}
        <div>
          <label htmlFor="register-name" className="auth-label">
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
            className={`nb-input w-full ${errors.name ? "field-error" : ""}`}
          />
          {errors.name && (
            <p id="register-name-error" className="field-error-message">{errors.name}</p>
          )}
        </div>
        <div>
          <label htmlFor="register-email" className="auth-label">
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
            className={`nb-input w-full ${errors.email ? "field-error" : ""}`}
          />
          {errors.email && (
            <p id="register-email-error" className="field-error-message">{errors.email}</p>
          )}
        </div>
        <PasswordField id="register-password" name="password" label={t("password")} value={password} onChange={(value) => handleChange("password", value)} autoComplete="new-password" showLabel={t("showPassword")} hideLabel={t("hidePassword")} error={errors.password} help={t("passwordRequirements")} />
        <button
          type="submit"
          disabled={loading || hasErrors}
          className="nb-btn bg-yellow w-full disabled:opacity-50"
        >
          {loading ? "…" : t("registerButton")}
        </button>
        <p className="auth-legal-note">
          {locale === "fr" ? "En créant un compte, vous reconnaissez avoir lu les " : "By creating an account, you acknowledge that you have read the "}
          <Link href="/legal/terms">{locale === "fr" ? "Conditions d’utilisation" : "Terms of Use"}</Link>
          {locale === "fr" ? " et la " : " and the "}
          <Link href="/legal/privacy">{locale === "fr" ? "Politique de confidentialité" : "Privacy Policy"}</Link>.
        </p>
        <p className="text-sm text-center font-medium">
          {t("haveAccount")}{" "}
          <Link href="/login" className="font-medium underline decoration-2 hover:bg-yellow">
            {t("loginTitle")}
          </Link>
        </p>
      </form>
    </div>
  );
}

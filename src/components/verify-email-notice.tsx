"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Link } from "@/i18n/navigation";

/**
 * Écran affiché après une inscription (ou une connexion) qui attend la
 * confirmation de l'adresse e-mail.
 *
 * Le renvoi du lien est indispensable : le premier e-mail se perd
 * régulièrement (indésirables, délai de remise), et sans bouton l'utilisateur
 * n'a aucun moyen de débloquer son compte seul.
 */
export function VerifyEmailNotice({ email }: { email: string }) {
  const t = useTranslations("auth");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function resend() {
    setState("sending");
    const { error } = await authClient.sendVerificationEmail({ email });
    setState(error ? "error" : "sent");
  }

  return (
    <div className="auth-shell flex items-center justify-center px-4">
      <div className="nb-card w-full max-w-sm space-y-4 p-8 text-center">
        <h1 className="text-2xl font-semibold">{t("verifyEmailTitle")}</h1>
        <p className="text-sm leading-relaxed text-muted">
          {t("verifyEmailBody", { email })}
        </p>
        <p className="text-sm leading-relaxed text-muted">{t("verifyEmailSpam")}</p>

        {state === "sent" && <p className="notice notice-success">{t("verifyEmailResent")}</p>}
        {state === "error" && <p className="notice notice-danger">{t("verifyEmailResendError")}</p>}

        <button
          type="button"
          onClick={resend}
          disabled={state === "sending"}
          className="nb-btn bg-blue w-full disabled:opacity-50"
        >
          {state === "sending" ? "…" : t("verifyEmailResend")}
        </button>
        <p className="text-sm font-medium">
          <Link href="/login" className="font-medium underline decoration-2 hover:bg-yellow">
            {t("loginTitle")}
          </Link>
        </p>
      </div>
    </div>
  );
}

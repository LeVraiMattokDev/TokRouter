"use client";

import { useState } from "react";
import { sendTestEmailAction } from "@/lib/team-actions";
import type { SmtpCheck } from "@/lib/mailer";

/**
 * Diagnostic SMTP. `sendEmail` propage ses erreurs et il est appelé pendant
 * l'inscription : un hôte injoignable ou un mot de passe erroné casserait
 * toute création de compte. Cet écran permet de le constater avant.
 */
export function SmtpPanel({ check, adminEmail }: { check: SmtpCheck; adminEmail: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function sendTest() {
    setBusy(true);
    setResult(null);
    try {
      await sendTestEmailAction();
      setFailed(false);
      setResult(`Message envoyé à ${adminEmail}. S’il n’arrive pas, regardez les indésirables et les journaux du serveur SMTP.`);
    } catch (cause) {
      setFailed(true);
      setResult(cause instanceof Error ? cause.message : "L’envoi a échoué.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="nb-card space-y-3 p-5">
      <div>
        <h2 className="font-semibold">Envoi d’e-mails (SMTP)</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          Sans SMTP, les e-mails sont journalisés en console et la confirmation d’adresse
          reste désactivée — l’exiger sans envoi possible bloquerait définitivement toute
          inscription. Une fois SMTP actif, une erreur de configuration ferait échouer les
          inscriptions : testez ici avant de compter dessus.
        </p>
      </div>

      {!check.configured ? (
        <p className="text-sm">
          <span className="nb-tag text-xs">Non configuré</span>{" "}
          <span className="text-muted">
            Renseignez <code>SMTP_HOST</code> pour activer l’envoi réel.
          </span>
        </p>
      ) : check.ok ? (
        <div className="space-y-1 text-sm">
          <p>
            <span className="nb-tag bg-green text-xs">Connexion établie</span>
          </p>
          <p className="text-muted">
            {check.host}:{check.port} · {check.secure ? "TLS direct" : "STARTTLS"} ·{" "}
            {check.authenticated ? "authentifié" : "sans authentification"}
          </p>
        </div>
      ) : (
        <div className="space-y-1 text-sm">
          <p>
            <span className="nb-tag text-xs text-red">Connexion impossible</span>
          </p>
          <p className="text-muted">
            {check.host}:{check.port}
          </p>
          <p className="font-mono text-xs text-red">{check.error}</p>
          <p className="text-muted">
            Tant que ceci échoue, une inscription tentant d’envoyer un lien de confirmation
            échouera aussi.
          </p>
        </div>
      )}

      {check.configured && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void sendTest()}
            className="nb-btn disabled:opacity-50"
          >
            {busy ? "Envoi…" : "Envoyer un e-mail de test"}
          </button>
          {result && (
            <p role="alert" className={`text-sm ${failed ? "font-medium text-red" : "text-muted"}`}>
              {result}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

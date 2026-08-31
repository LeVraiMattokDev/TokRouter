/**
 * Envoi d'e-mails via SMTP (nodemailer). Si aucune configuration SMTP n'est
 * fournie (SMTP_HOST manquant), l'e-mail est simplement journalisé en
 * console — utile en développement, comme le DEV_MODE de Stripe.
 */
export function isSmtpConfigured(): boolean {
  return !!process.env.SMTP_HOST;
}

/**
 * La vérification d'adresse n'est exigée que si les e-mails partent
 * réellement. L'activer sans SMTP rendrait toute inscription définitivement
 * bloquée : le compte serait créé, mais le lien de confirmation n'arriverait
 * jamais.
 */
export function isEmailVerificationEnabled(): boolean {
  return isSmtpConfigured();
}

let transporter: import("nodemailer").Transporter | null = null;

async function getTransporter() {
  if (transporter) return transporter;
  const nodemailer = await import("nodemailer");
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  return transporter;
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
}) {
  const { to, subject, html, text } = opts;

  if (!isSmtpConfigured()) {
    console.log(
      `[mailer] SMTP non configuré — e-mail simulé.\nÀ: ${to}\nSujet: ${subject}\n${text}`,
    );
    return;
  }

  const from = process.env.SMTP_FROM || "TokRouter <no-reply@tokrouter.local>";
  const mailer = await getTransporter();
  await mailer.sendMail({ from, to, subject, html, text });
}

export type SmtpCheck =
  | { configured: false }
  | { configured: true; ok: true; host: string; port: number; secure: boolean; authenticated: boolean }
  | { configured: true; ok: false; host: string; port: number; error: string };

/**
 * Teste la connexion SMTP sans envoyer de message.
 *
 * Indispensable avant d'activer SMTP en production : `sendEmail` **propage**
 * ses erreurs, et il est appelé pendant l'inscription (envoi du lien de
 * confirmation). Un hôte injoignable ou un mot de passe erroné ferait donc
 * échouer toute création de compte en 500 — et le formulaire afficherait une
 * erreur générique sans rapport avec la vraie cause.
 *
 * `verify()` ouvre la connexion, négocie TLS et tente l'authentification si
 * des identifiants sont fournis. C'est exactement ce que fera le premier envoi
 * réel, sans déranger personne.
 */
export async function verifySmtp(): Promise<SmtpCheck> {
  if (!isSmtpConfigured()) return { configured: false };

  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT ?? 587);
  const secure = process.env.SMTP_SECURE === "true";

  try {
    const mailer = await getTransporter();
    await mailer.verify();
    return {
      configured: true,
      ok: true,
      host,
      port,
      secure,
      authenticated: !!process.env.SMTP_USER,
    };
  } catch (error) {
    // Le message d'erreur SMTP peut contenir l'hôte et le nom d'utilisateur,
    // jamais le mot de passe. On le tronque et on ne l'expose qu'à un admin.
    const message = error instanceof Error ? error.message : String(error);
    return { configured: true, ok: false, host, port, error: message.slice(0, 200) };
  }
}

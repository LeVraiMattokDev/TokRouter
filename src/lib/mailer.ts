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

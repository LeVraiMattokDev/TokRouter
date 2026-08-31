import { betterAuth, APIError } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { and, eq, gt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { isEmailVerificationEnabled, sendEmail } from "./mailer";
import { clientIp } from "./client-ip";

const authBaseUrl =
  process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL;

export const auth = betterAuth({
  // En production, Better Auth doit connaître l'URL publique pour accepter
  // les requêtes derrière le proxy et générer des redirections correctes.
  ...(authBaseUrl
    ? { baseURL: authBaseUrl, trustedOrigins: [authBaseUrl] }
    : {}),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    revokeSessionsOnPasswordReset: true,
    // Sans vérification, n'importe qui peut créer un compte au nom de
    // l'adresse d'un tiers, recevoir des crédits d'essai et laisser l'adresse
    // inutilisable pour son propriétaire réel. Conditionné à la présence de
    // SMTP : sans envoi d'e-mail, exiger une confirmation rendrait toute
    // inscription définitivement bloquée.
    requireEmailVerification: isEmailVerificationEnabled(),
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Réinitialisation de votre mot de passe TokRouter",
        text: `Bonjour,\n\nUne réinitialisation de mot de passe a été demandée pour votre compte TokRouter. Cliquez sur le lien suivant pour choisir un nouveau mot de passe (valable 1 heure) :\n\n${url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.`,
        html: `<p>Bonjour,</p><p>Une réinitialisation de mot de passe a été demandée pour votre compte TokRouter. Cliquez sur le lien suivant pour choisir un nouveau mot de passe (valable 1 heure) :</p><p><a href="${url}">${url}</a></p><p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>`,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: isEmailVerificationEnabled(),
    // Le lien de confirmation ouvre directement une session : sans cela,
    // l'utilisateur devrait ressaisir son mot de passe juste après avoir
    // cliqué, sans raison.
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Confirmez votre adresse e-mail TokRouter",
        text: `Bonjour,\n\nConfirmez votre adresse e-mail pour activer votre compte TokRouter :\n\n${url}\n\nSi vous n'êtes pas à l'origine de cette inscription, ignorez cet e-mail : le compte restera inactif.`,
        html: `<p>Bonjour,</p><p>Confirmez votre adresse e-mail pour activer votre compte TokRouter :</p><p><a href="${url}">${url}</a></p><p>Si vous n'êtes pas à l'origine de cette inscription, ignorez cet e-mail : le compte restera inactif.</p>`,
      });
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "user",
        input: false,
      },
      signupIp: {
        type: "string",
        input: false,
        required: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (u) => {
          const reqHeaders = await headers();
          const ip = clientIp(reqHeaders);

          // Limite d'inscription : 3 comptes par IP toutes les 15 minutes.
          //
          // Sans adresse identifiable, la limite est simplement ignorée. Le
          // repli précédent était la chaîne littérale « 127.0.0.1 », ce qui
          // rangeait *toutes* les inscriptions dans le même compteur : dès le
          // troisième compte, plus personne au monde ne pouvait s'inscrire, et
          // la panne se réparait toute seule au bout de quinze minutes, donc
          // sans jamais être diagnostiquée. Entre laisser passer quelques
          // inscriptions non comptées et fermer l'inscription à tout le monde,
          // c'est la disponibilité qui l'emporte — même arbitrage que pour la
          // validation de configuration au démarrage (voir SECURITY.md).
          if (ip) {
            const fifteenMinutesAgo = new Date();
            fifteenMinutesAgo.setMinutes(fifteenMinutesAgo.getMinutes() - 15);

            const [row] = await db
              .select({ count: sql<number>`count(*)::int` })
              .from(schema.user)
              .where(
                and(
                  eq(schema.user.signupIp, ip),
                  gt(schema.user.createdAt, fifteenMinutesAgo)
                )
              );

            if (row && row.count >= 3) {
              throw new APIError("BAD_REQUEST", {
                message: "Too many accounts created from this IP address. Please wait 15 minutes.",
              });
            }
          }

          const adminEmail = process.env.ADMIN_EMAIL?.toLowerCase();
          const role =
            adminEmail && u.email.toLowerCase() === adminEmail
              ? "admin"
              : "user";
          return {
            data: {
              ...u,
              role,
              signupIp: ip,
            },
          };
        },
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;

import { and, eq, isNotNull, isNull, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  account as accountTable,
  apiKeys,
  conversations,
  creditClaimRedemptions,
  creditTransactions,
  pinllmEntitlementAuditLogs,
  rateLimitCounters,
  session as sessionTable,
  usageRecords,
  user as userTable,
  verification as verificationTable,
} from "@/db/schema";
import { getRetentionMonths } from "./settings";
import { syncModels } from "./openrouter";

/**
 * Travaux de maintenance périodiques.
 *
 * Deux promesses du site n'étaient tenues par aucun code :
 *
 * 1. « Le compte est désactivé immédiatement puis supprimé définitivement
 *    après 14 jours » (FAQ, politique de confidentialité). `deletionScheduledFor`
 *    était bien posée, mais rien ne repassait ensuite : les comptes
 *    « supprimés » restaient indéfiniment en base, e-mail et IP compris.
 * 2. Les durées de conservation annoncées (conversations et journaux d'API,
 *    journaux techniques). Aucune purge n'existait.
 *
 * Ces travaux sont déclenchés par `/api/cron/maintenance` (planificateur
 * externe) ou depuis Admin → Maintenance. Ils sont idempotents : les relancer
 * ne fait rien de plus que le premier passage.
 */

export type MaintenanceReport = {
  ranAt: string;
  durationMs: number;
  anonymizedAccounts: number;
  deletedConversations: number;
  deletedUsageRecords: number;
  deletedCreditTransactions: number;
  deletedPinllmAuditLogs: number;
  deletedExpiredSessions: number;
  deletedExpiredVerifications: number;
  deletedRateLimitCounters: number;
  syncedModels: number | null;
  errors: string[];
};

function monthsAgo(months: number): Date {
  const date = new Date();
  date.setMonth(date.getMonth() - months);
  return date;
}

/**
 * Anonymise un compte dont le délai de restauration de 14 jours est écoulé.
 *
 * Le compte n'est pas supprimé de la table `user` : `credit_transactions` le
 * référence en `on delete cascade`, et une suppression ligne à ligne
 * emporterait donc le grand livre comptable, que la politique de
 * confidentialité annonce conserver dix ans. On retire l'identité et on garde
 * l'écriture — c'est ce que demandent simultanément le droit à l'effacement
 * et l'obligation de conservation comptable.
 *
 * Tout ce qui est réellement personnel disparaît : identifiants de connexion,
 * sessions, clés API, conversations et pièces jointes, réclamations de codes.
 */
export async function anonymizeAccount(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    // Identifiants de connexion : le compte ne doit plus pouvoir s'authentifier.
    await tx.delete(accountTable).where(eq(accountTable.userId, userId));
    await tx.delete(sessionTable).where(eq(sessionTable.userId, userId));
    await tx.delete(apiKeys).where(eq(apiKeys.userId, userId));
    // Les messages et pièces jointes partent en cascade avec la conversation.
    await tx.delete(conversations).where(eq(conversations.userId, userId));
    await tx
      .delete(creditClaimRedemptions)
      .where(eq(creditClaimRedemptions.userId, userId));

    const anonymizedAt = new Date();
    await tx
      .update(userTable)
      .set({
        // L'adresse réelle est libérée : la personne peut se réinscrire.
        // Le domaine `.invalid` est réservé par la RFC 2606, donc jamais
        // routable — aucun e-mail ne partira vers cette adresse.
        email: `deleted-${userId}@deleted.invalid`,
        name: "Compte supprimé",
        image: null,
        signupIp: null,
        stripeCustomerId: null,
        emailVerified: false,
        anonymizedAt,
        // `deletionScheduledFor` reste renseignée : `getSession` s'en sert
        // pour refuser toute session résiduelle.
        updatedAt: anonymizedAt,
      })
      .where(eq(userTable.id, userId));
  });
}

/** Comptes dont les 14 jours de restauration sont écoulés. */
export async function anonymizeExpiredAccounts(): Promise<number> {
  const expired = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(
      and(
        isNotNull(userTable.deletionScheduledFor),
        lte(userTable.deletionScheduledFor, new Date()),
        isNull(userTable.anonymizedAt),
      ),
    );

  for (const { id } of expired) {
    await anonymizeAccount(id);
  }
  return expired.length;
}

/** Conversations et messages au-delà de la durée de conservation annoncée. */
export async function purgeOldConversations(months: number): Promise<number> {
  const cutoff = monthsAgo(months);
  // `updatedAt` plutôt que `createdAt` : une conversation encore active il y a
  // un mois n'est pas une archive, quelle que soit sa date d'ouverture.
  const deleted = await db
    .delete(conversations)
    .where(lt(conversations.updatedAt, cutoff))
    .returning({ id: conversations.id });
  return deleted.length;
}

/** Journaux d'usage (volumes de tokens et coûts, sans contenu de message). */
export async function purgeOldUsageRecords(months: number): Promise<number> {
  const deleted = await db
    .delete(usageRecords)
    .where(lt(usageRecords.createdAt, monthsAgo(months)))
    .returning({ id: usageRecords.id });
  return deleted.length;
}

/**
 * Grand livre des crédits. Purgé sur un horizon bien plus long : c'est une
 * pièce comptable, pas une donnée d'usage.
 */
export async function purgeOldCreditTransactions(months: number): Promise<number> {
  const deleted = await db
    .delete(creditTransactions)
    .where(lt(creditTransactions.createdAt, monthsAgo(months)))
    .returning({ id: creditTransactions.id });
  return deleted.length;
}

/** Journal d'audit des droits PinLLM. */
export async function purgeOldPinllmAuditLogs(months: number): Promise<number> {
  const deleted = await db
    .delete(pinllmEntitlementAuditLogs)
    .where(lt(pinllmEntitlementAuditLogs.createdAt, monthsAgo(months)))
    .returning({ id: pinllmEntitlementAuditLogs.id });
  return deleted.length;
}

/**
 * Sessions expirées. Better Auth les ignore déjà à la lecture, mais elles
 * portent une adresse IP et un user-agent : les garder après expiration
 * revient à conserver une donnée personnelle sans usage.
 */
export async function purgeExpiredSessions(): Promise<number> {
  const deleted = await db
    .delete(sessionTable)
    .where(lt(sessionTable.expiresAt, new Date()))
    .returning({ id: sessionTable.id });
  return deleted.length;
}

/** Jetons de vérification et de réinitialisation expirés. */
export async function purgeExpiredVerifications(): Promise<number> {
  const deleted = await db
    .delete(verificationTable)
    .where(lt(verificationTable.expiresAt, new Date()))
    .returning({ id: verificationTable.id });
  return deleted.length;
}

/**
 * Compteurs de limitation de débit. La fenêtre fait une minute ; au-delà de
 * 24 h une ligne ne sert plus qu'à faire grossir la table.
 */
export async function purgeOldRateLimitCounters(): Promise<number> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(rateLimitCounters)
    .where(lt(rateLimitCounters.windowStart, cutoff))
    .returning({ key: rateLimitCounters.key });
  return deleted.length;
}

/**
 * Enchaîne tous les travaux. Chaque étape est isolée : l'échec de la
 * synchronisation du catalogue (réseau) ne doit pas empêcher la purge des
 * données personnelles, et inversement.
 */
export async function runMaintenance(options: { syncCatalog?: boolean } = {}): Promise<MaintenanceReport> {
  const startedAt = Date.now();
  const errors: string[] = [];
  const retention = await getRetentionMonths();

  async function step<T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await run();
    } catch (error) {
      errors.push(`${label} : ${error instanceof Error ? error.message : String(error)}`);
      return fallback;
    }
  }

  const anonymizedAccounts = await step("anonymisation des comptes", anonymizeExpiredAccounts, 0);
  const deletedConversations = await step(
    "purge des conversations",
    () => purgeOldConversations(retention.conversationMonths),
    0,
  );
  const deletedUsageRecords = await step(
    "purge des journaux d'usage",
    () => purgeOldUsageRecords(retention.usageMonths),
    0,
  );
  const deletedCreditTransactions = await step(
    "purge du grand livre",
    () => purgeOldCreditTransactions(retention.billingMonths),
    0,
  );
  const deletedPinllmAuditLogs = await step(
    "purge du journal PinLLM",
    () => purgeOldPinllmAuditLogs(retention.technicalMonths),
    0,
  );
  const deletedExpiredSessions = await step("purge des sessions", purgeExpiredSessions, 0);
  const deletedExpiredVerifications = await step(
    "purge des jetons de vérification",
    purgeExpiredVerifications,
    0,
  );
  const deletedRateLimitCounters = await step(
    "purge des compteurs de débit",
    purgeOldRateLimitCounters,
    0,
  );

  // La synchronisation du catalogue tient la promesse des CGV (« le tarif
  // appliqué est celui affiché sur /models ») : sans elle, un changement de
  // prix fournisseur n'apparaît qu'au prochain clic manuel d'un admin.
  const syncedModels = options.syncCatalog === false
    ? null
    : await step("synchronisation du catalogue", () => syncModels(), null as number | null);

  return {
    ranAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    anonymizedAccounts,
    deletedConversations,
    deletedUsageRecords,
    deletedCreditTransactions,
    deletedPinllmAuditLogs,
    deletedExpiredSessions,
    deletedExpiredVerifications,
    deletedRateLimitCounters,
    syncedModels,
    errors,
  };
}

/** Volumétrie affichée dans Admin → Maintenance avant de lancer une purge. */
export async function getMaintenancePreview() {
  const retention = await getRetentionMonths();
  const now = new Date();

  const [[pendingAccounts], [oldConversations], [oldUsage], [expiredSessions], [staleCounters]] =
    await Promise.all([
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(userTable)
        .where(
          and(
            isNotNull(userTable.deletionScheduledFor),
            lte(userTable.deletionScheduledFor, now),
            isNull(userTable.anonymizedAt),
          ),
        ),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(conversations)
        .where(lt(conversations.updatedAt, monthsAgo(retention.conversationMonths))),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(usageRecords)
        .where(lt(usageRecords.createdAt, monthsAgo(retention.usageMonths))),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(sessionTable)
        .where(lt(sessionTable.expiresAt, now)),
      db
        .select({ n: sql<number>`count(*)::int` })
        .from(rateLimitCounters)
        .where(lt(rateLimitCounters.windowStart, new Date(Date.now() - 24 * 60 * 60 * 1000))),
    ]);

  return {
    retention,
    pendingAccountAnonymizations: pendingAccounts?.n ?? 0,
    expiredConversations: oldConversations?.n ?? 0,
    expiredUsageRecords: oldUsage?.n ?? 0,
    expiredSessions: expiredSessions?.n ?? 0,
    staleRateLimitCounters: staleCounters?.n ?? 0,
  };
}

/** Messages de suivi affichés dans les logs du planificateur. */
export function formatMaintenanceReport(report: MaintenanceReport): string {
  const parts = [
    `comptes anonymisés: ${report.anonymizedAccounts}`,
    `conversations: ${report.deletedConversations}`,
    `usage: ${report.deletedUsageRecords}`,
    `grand livre: ${report.deletedCreditTransactions}`,
    `audit PinLLM: ${report.deletedPinllmAuditLogs}`,
    `sessions: ${report.deletedExpiredSessions}`,
    `jetons: ${report.deletedExpiredVerifications}`,
    `compteurs: ${report.deletedRateLimitCounters}`,
    `catalogue: ${report.syncedModels ?? "ignoré"}`,
  ];
  const suffix = report.errors.length > 0 ? ` — erreurs: ${report.errors.join(" | ")}` : "";
  return `[maintenance] ${report.durationMs} ms — ${parts.join(", ")}${suffix}`;
}

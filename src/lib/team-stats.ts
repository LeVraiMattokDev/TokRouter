import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { creditTransactions, teamMembers, usageRecords, user as userTable } from "@/db/schema";

/**
 * Statistiques d'équipe.
 *
 * Deux sources distinctes, et la distinction compte :
 *
 * - `credit_transactions` est le **ledger** : ce qui a réellement été débité
 *   de la cagnotte, avec l'auteur. C'est lui qui fait foi pour « qui a
 *   dépensé combien », et c'est sur lui que se calculent les plafonds.
 * - `usage_records` porte le **détail technique** — modèle, jetons — mais n'a
 *   pas de notion d'équipe. On le recoupe par appartenance, ce qui suffit
 *   pour un classement par modèle mais ne remplace pas le ledger.
 *
 * Mélanger les deux donnerait des totaux qui ne tombent pas juste.
 */

function monthsAgo(months: number): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, 1));
}

export type TeamMemberSpend = {
  userId: string;
  name: string;
  email: string;
  spent: number;
  requests: number;
};

/** Dépense par membre sur le mois calendaire en cours, depuis le ledger. */
export async function spendByMember(teamId: string): Promise<TeamMemberSpend[]> {
  const rows = await db
    .select({
      userId: creditTransactions.userId,
      name: userTable.name,
      email: userTable.email,
      spent: sql<string>`coalesce(sum(-${creditTransactions.amount}), 0)`,
      requests: sql<number>`count(*)::int`,
    })
    .from(creditTransactions)
    .innerJoin(userTable, eq(creditTransactions.userId, userTable.id))
    .where(
      and(
        eq(creditTransactions.teamId, teamId),
        eq(creditTransactions.type, "usage"),
        gte(creditTransactions.createdAt, monthsAgo(0)),
      ),
    )
    .groupBy(creditTransactions.userId, userTable.name, userTable.email)
    .orderBy(desc(sql`sum(-${creditTransactions.amount})`));

  return rows.map((r) => ({ ...r, spent: Number(r.spent) }));
}

export type TeamModelUsage = {
  modelId: string;
  requests: number;
  promptTokens: number;
  completionTokens: number;
  credits: number;
};

/**
 * Répartition par modèle sur trente jours.
 *
 * `usage_records` n'a pas de colonne d'équipe : on passe par les membres
 * actuels. Conséquence assumée — la consommation de quelqu'un qui a quitté
 * l'équipe n'apparaît plus ici, alors qu'elle reste dans le ledger. C'est le
 * bon compromis pour un classement de modèles ; ça ne le serait pas pour un
 * total facturé, qui doit venir du ledger.
 */
export async function usageByModel(teamId: string, days = 30): Promise<TeamModelUsage[]> {
  const since = new Date(Date.now() - days * 24 * 3600 * 1000);
  const rows = await db
    .select({
      modelId: usageRecords.modelId,
      requests: sql<number>`count(*)::int`,
      promptTokens: sql<string>`coalesce(sum(${usageRecords.promptTokens}), 0)`,
      completionTokens: sql<string>`coalesce(sum(${usageRecords.completionTokens}), 0)`,
      credits: sql<string>`coalesce(sum(${usageRecords.creditsCharged}), 0)`,
    })
    .from(usageRecords)
    .innerJoin(teamMembers, eq(teamMembers.userId, usageRecords.userId))
    .where(and(eq(teamMembers.teamId, teamId), gte(usageRecords.createdAt, since)))
    .groupBy(usageRecords.modelId)
    .orderBy(desc(sql`sum(${usageRecords.creditsCharged})`))
    .limit(20);

  return rows.map((r) => ({
    modelId: r.modelId,
    requests: r.requests,
    promptTokens: Number(r.promptTokens),
    completionTokens: Number(r.completionTokens),
    credits: Number(r.credits),
  }));
}

export type TeamMonthlySpend = { month: string; spent: number };

/** Dépense de la cagnotte mois par mois, du plus ancien au plus récent. */
export async function spendByMonth(teamId: string, months = 6): Promise<TeamMonthlySpend[]> {
  const rows = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${creditTransactions.createdAt}), 'YYYY-MM')`,
      spent: sql<string>`coalesce(sum(-${creditTransactions.amount}), 0)`,
    })
    .from(creditTransactions)
    .where(
      and(
        eq(creditTransactions.teamId, teamId),
        eq(creditTransactions.type, "usage"),
        gte(creditTransactions.createdAt, monthsAgo(months - 1)),
      ),
    )
    .groupBy(sql`date_trunc('month', ${creditTransactions.createdAt})`)
    .orderBy(sql`date_trunc('month', ${creditTransactions.createdAt})`);

  return rows.map((r) => ({ month: r.month, spent: Number(r.spent) }));
}

export type TeamStats = {
  byMember: TeamMemberSpend[];
  byModel: TeamModelUsage[];
  byMonth: TeamMonthlySpend[];
  spentThisMonth: number;
  requestsThisMonth: number;
};

export async function getTeamStats(teamId: string): Promise<TeamStats> {
  const [byMember, byModel, byMonth] = await Promise.all([
    spendByMember(teamId),
    usageByModel(teamId),
    spendByMonth(teamId),
  ]);
  return {
    byMember,
    byModel,
    byMonth,
    // Recomposés depuis le détail plutôt que requêtés à part : deux requêtes
    // séparées peuvent tomber de part et d'autre d'une écriture et afficher
    // un total qui ne correspond pas à la somme du tableau juste en dessous.
    spentThisMonth: byMember.reduce((sum, m) => sum + m.spent, 0),
    requestsThisMonth: byMember.reduce((sum, m) => sum + m.requests, 0),
  };
}

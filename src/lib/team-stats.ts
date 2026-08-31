import { and, asc, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { withTeamScope, type ScopedDb } from "@/db/team-scope";
import { creditTransactions, teamMembers, usageRecords, user as userTable } from "@/db/schema";

/**
 * Statistiques d'équipe.
 *
 * Deux sources, et la distinction compte :
 *
 * - `credit_transactions` est le **ledger** : ce qui a réellement été débité
 *   de la cagnotte, avec l'auteur. Il fait foi pour l'argent, parce qu'il
 *   porte aussi les recharges et les ajustements.
 * - `usage_records` porte le **détail technique** — modèle, jetons, canal —
 *   et, depuis qu'il porte `team_id`, il ne décrit que ce que l'équipe a
 *   réellement payé.
 *
 * Cette colonne est la correction d'un défaut qui faussait tout : le détail
 * était auparavant recoupé par « membres de l'équipe », ce qui comptait aussi
 * ce que ces mêmes personnes consommaient sur leur compte personnel. Une
 * équipe de cinq gros utilisateurs voyait donc l'activité de la plateforme,
 * pas la sienne. Un `team_id` sur la ligne d'usage est la seule façon de
 * distinguer les deux : l'appartenance ne dit pas qui a payé.
 */

function startOfMonthUtc(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function monthsAgo(months: number): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - months, 1));
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 3600 * 1000);
}

const num = (v: unknown) => Number(v ?? 0);

// ---------------------------------------------------------------------------
// Argent — depuis le ledger
// ---------------------------------------------------------------------------

export type TeamMemberSpend = {
  userId: string;
  name: string;
  email: string;
  role: string;
  spent: number;
  requests: number;
  /** Dernière requête payée par l'équipe, `null` si jamais. */
  lastActiveAt: Date | null;
};

/** Dépense par membre sur le mois calendaire en cours. */
export async function spendByMember(conn: ScopedDb, teamId: string): Promise<TeamMemberSpend[]> {
  const rows = await conn
    .select({
      userId: creditTransactions.userId,
      name: userTable.name,
      email: userTable.email,
      role: sql<string>`coalesce(${teamMembers.role}, 'former')`,
      spent: sql<string>`coalesce(sum(-${creditTransactions.amount}), 0)`,
      requests: sql<number>`count(*)::int`,
      lastActiveAt: sql<Date | null>`max(${creditTransactions.createdAt})`,
    })
    .from(creditTransactions)
    .innerJoin(userTable, eq(creditTransactions.userId, userTable.id))
    // `left` et non `inner` : quelqu'un qui a quitté l'équipe garde sa trace
    // dans le ledger, et l'effacer du tableau ferait un total qui ne tombe
    // pas juste face à la cagnotte réellement dépensée.
    .leftJoin(
      teamMembers,
      and(eq(teamMembers.userId, creditTransactions.userId), eq(teamMembers.teamId, teamId)),
    )
    .where(
      and(
        eq(creditTransactions.teamId, teamId),
        eq(creditTransactions.type, "usage"),
        gte(creditTransactions.createdAt, startOfMonthUtc()),
      ),
    )
    .groupBy(creditTransactions.userId, userTable.name, userTable.email, teamMembers.role)
    .orderBy(desc(sql`sum(-${creditTransactions.amount})`));

  return rows.map((r) => ({
    userId: r.userId!,
    name: r.name,
    email: r.email,
    role: r.role,
    spent: num(r.spent),
    requests: r.requests,
    lastActiveAt: r.lastActiveAt ? new Date(r.lastActiveAt) : null,
  }));
}

export type TeamMonthlySpend = { month: string; spent: number };

/** Dépense de la cagnotte mois par mois, du plus ancien au plus récent. */
export async function spendByMonth(conn: ScopedDb, teamId: string, months = 6): Promise<TeamMonthlySpend[]> {
  const rows = await conn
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
    .orderBy(asc(sql`date_trunc('month', ${creditTransactions.createdAt})`));

  return rows.map((r) => ({ month: r.month, spent: num(r.spent) }));
}

// ---------------------------------------------------------------------------
// Détail technique — depuis les lignes d'usage payées par l'équipe
// ---------------------------------------------------------------------------

export type TeamModelUsage = {
  modelId: string;
  requests: number;
  promptTokens: number;
  completionTokens: number;
  credits: number;
};

/** Répartition par modèle, sur les seules requêtes payées par l'équipe. */
export async function usageByModel(conn: ScopedDb, teamId: string, days = 30): Promise<TeamModelUsage[]> {
  const rows = await conn
    .select({
      modelId: usageRecords.modelId,
      requests: sql<number>`count(*)::int`,
      promptTokens: sql<string>`coalesce(sum(${usageRecords.promptTokens}), 0)`,
      completionTokens: sql<string>`coalesce(sum(${usageRecords.completionTokens}), 0)`,
      credits: sql<string>`coalesce(sum(${usageRecords.creditsCharged}), 0)`,
    })
    .from(usageRecords)
    .where(and(eq(usageRecords.teamId, teamId), gte(usageRecords.createdAt, daysAgo(days))))
    .groupBy(usageRecords.modelId)
    .orderBy(desc(sql`sum(${usageRecords.creditsCharged})`))
    .limit(20);

  return rows.map((r) => ({
    modelId: r.modelId,
    requests: r.requests,
    promptTokens: num(r.promptTokens),
    completionTokens: num(r.completionTokens),
    credits: num(r.credits),
  }));
}

export type TeamDailyUsage = { day: string; requests: number; credits: number };

/**
 * Activité jour par jour, trous compris.
 *
 * La série est complétée côté SQL (`generate_series`) : un graphe qui saute
 * les jours sans activité donne une courbe fausse, où deux points éloignés de
 * trois semaines paraissent consécutifs.
 */
export async function usageByDay(conn: ScopedDb, teamId: string, days = 30): Promise<TeamDailyUsage[]> {
  // Le pilote ne sérialise pas un `Date` dans du SQL brut : on passe une
  // chaîne ISO explicitement typée côté base.
  const since = daysAgo(days - 1).toISOString();
  const rows = await conn.execute<{ day: string; requests: number; credits: string }>(sql`
    SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
           count(u.id)::int AS requests,
           coalesce(sum(u.credits_charged), 0) AS credits
      FROM generate_series(date_trunc('day', ${since}::timestamp),
                           date_trunc('day', now()),
                           interval '1 day') AS d(day)
      LEFT JOIN usage_records u
        ON u.team_id = ${teamId}
       AND date_trunc('day', u.created_at) = d.day
     GROUP BY d.day
     ORDER BY d.day
  `);

  return [...rows].map((r) => ({
    day: r.day,
    requests: Number(r.requests),
    credits: num(r.credits),
  }));
}

export type TeamSourceUsage = { source: string; requests: number; credits: number };

/** Répartition entre le chat et l'API : comment l'équipe se sert de l'outil. */
export async function usageBySource(conn: ScopedDb, teamId: string, days = 30): Promise<TeamSourceUsage[]> {
  const rows = await conn
    .select({
      source: usageRecords.source,
      requests: sql<number>`count(*)::int`,
      credits: sql<string>`coalesce(sum(${usageRecords.creditsCharged}), 0)`,
    })
    .from(usageRecords)
    .where(and(eq(usageRecords.teamId, teamId), gte(usageRecords.createdAt, daysAgo(days))))
    .groupBy(usageRecords.source)
    .orderBy(desc(sql`count(*)`));

  return rows.map((r) => ({ source: r.source, requests: r.requests, credits: num(r.credits) }));
}

export type TeamIdleMember = { userId: string; name: string; email: string; joinedAt: Date };

/**
 * Membres qui n'ont rien consommé sur la période : des sièges payés pour rien.
 * C'est l'indicateur le plus actionnable du lot — il se traduit directement en
 * sièges à retirer ou en gens à accompagner.
 */
export async function idleMembers(conn: ScopedDb, teamId: string, days = 30): Promise<TeamIdleMember[]> {
  // « Actif » = a dépensé la cagnotte, donc le ledger — la même source que le
  // tableau par membre. Le déduire des lignes d'usage les faisait diverger :
  // quelqu'un pouvait figurer dans « par membre » avec des requêtes **et**
  // dans « sièges inactifs », ce qui ne veut plus rien dire.
  const active = conn
    .select({ userId: creditTransactions.userId })
    .from(creditTransactions)
    .where(
      and(
        eq(creditTransactions.teamId, teamId),
        eq(creditTransactions.type, "usage"),
        gte(creditTransactions.createdAt, daysAgo(days)),
      ),
    );

  const rows = await conn
    .select({
      userId: teamMembers.userId,
      name: userTable.name,
      email: userTable.email,
      joinedAt: teamMembers.createdAt,
    })
    .from(teamMembers)
    .innerJoin(userTable, eq(userTable.id, teamMembers.userId))
    .where(
      and(
        eq(teamMembers.teamId, teamId),
        sql`${teamMembers.userId} NOT IN ${active}`,
      ),
    )
    .orderBy(asc(teamMembers.createdAt));

  return rows.map((r) => ({ ...r, joinedAt: new Date(r.joinedAt) }));
}

export type TeamTotals = {
  requests: number;
  credits: number;
  promptTokens: number;
  completionTokens: number;
  activeMembers: number;
};

/** Totaux sur la fenêtre, en une passe. */
export async function totals(conn: ScopedDb, teamId: string, days = 30): Promise<TeamTotals> {
  const [row] = await conn
    .select({
      requests: sql<number>`count(*)::int`,
      credits: sql<string>`coalesce(sum(${usageRecords.creditsCharged}), 0)`,
      promptTokens: sql<string>`coalesce(sum(${usageRecords.promptTokens}), 0)`,
      completionTokens: sql<string>`coalesce(sum(${usageRecords.completionTokens}), 0)`,
      activeMembers: sql<number>`count(distinct ${usageRecords.userId})::int`,
    })
    .from(usageRecords)
    .where(and(eq(usageRecords.teamId, teamId), gte(usageRecords.createdAt, daysAgo(days))));

  return {
    requests: row?.requests ?? 0,
    credits: num(row?.credits),
    promptTokens: num(row?.promptTokens),
    completionTokens: num(row?.completionTokens),
    activeMembers: row?.activeMembers ?? 0,
  };
}

async function memberCount(conn: ScopedDb, teamId: string): Promise<number> {
  const [row] = await conn
    .select({ n: sql<number>`count(*)::int` })
    .from(teamMembers)
    .where(eq(teamMembers.teamId, teamId));
  return row?.n ?? 0;
}

export type TeamStats = {
  /** Fenêtre du détail technique, en jours. */
  windowDays: number;
  byMember: TeamMemberSpend[];
  byModel: TeamModelUsage[];
  byMonth: TeamMonthlySpend[];
  byDay: TeamDailyUsage[];
  bySource: TeamSourceUsage[];
  idle: TeamIdleMember[];
  totals: TeamTotals;
  memberCount: number;
  /** Mois calendaire en cours, depuis le ledger. */
  spentThisMonth: number;
  requestsThisMonth: number;
  /** Crédits moyens par requête sur la fenêtre. `0` si aucune requête. */
  avgCreditsPerRequest: number;
  /** Jetons moyens par requête sur la fenêtre. `0` si aucune requête. */
  avgTokensPerRequest: number;
};

/**
 * Toutes les lectures passent par `withTeamScope` : elles s'exécutent sur la
 * connexion cloisonnée, avec `app.team_id` posé, de sorte que la base elle-même
 * refuse les lignes d'une autre équipe. Elles sont **séquentielles à
 * l'intérieur d'une même transaction** — un pool ne peut pas paralléliser sur
 * une seule connexion, et `Promise.all` y entrelacerait les requêtes.
 */
export async function getTeamStats(teamId: string, days = 30): Promise<TeamStats> {
  const {
    byMember, byModel, byMonth, byDay, bySource, idle, agg, members,
  } = await withTeamScope(teamId, async (conn) => ({
    byMember: await spendByMember(conn, teamId),
    byModel: await usageByModel(conn, teamId, days),
    byMonth: await spendByMonth(conn, teamId),
    byDay: await usageByDay(conn, teamId, days),
    bySource: await usageBySource(conn, teamId, days),
    idle: await idleMembers(conn, teamId, days),
    agg: await totals(conn, teamId, days),
    members: await memberCount(conn, teamId),
  }));

  const tokens = agg.promptTokens + agg.completionTokens;
  return {
    windowDays: days,
    // Le nombre d'actifs est le complément des sièges inactifs, et non un
    // comptage à part : deux requêtes indépendantes pouvaient afficher « 1 / 2
    // actifs » au-dessus d'une liste où les deux membres avaient consommé.
    totals: { ...agg, activeMembers: Math.max(members - idle.length, 0) },
    byMember,
    byModel,
    byMonth,
    byDay,
    bySource,
    idle,
    memberCount: members,
    // Recomposés depuis le détail plutôt que requêtés à part : deux requêtes
    // séparées peuvent tomber de part et d'autre d'une écriture et afficher un
    // total qui ne correspond pas à la somme du tableau juste en dessous.
    spentThisMonth: byMember.reduce((sum, m) => sum + m.spent, 0),
    requestsThisMonth: byMember.reduce((sum, m) => sum + m.requests, 0),
    avgCreditsPerRequest: agg.requests > 0 ? agg.credits / agg.requests : 0,
    avgTokensPerRequest: agg.requests > 0 ? tokens / agg.requests : 0,
  };
}

// ---------------------------------------------------------------------------
// Vue d'ensemble pour l'administration
// ---------------------------------------------------------------------------

export type TeamOverviewRow = {
  teamId: string;
  name: string;
  status: string;
  creditBalance: number;
  seats: number;
  memberCount: number;
  activeMembers: number;
  requests: number;
  credits: number;
  lastActiveAt: Date | null;
};

/**
 * Une ligne par équipe, pour comparer d'un coup d'œil depuis l'administration.
 *
 * Tout est agrégé en une requête : une boucle qui appellerait `getTeamStats`
 * par équipe ferait huit requêtes chacune, et la page s'écroulerait dès la
 * dizaine d'équipes.
 */
export async function teamsOverview(days = 30): Promise<TeamOverviewRow[]> {
  const rows = await db.execute<{
    team_id: string;
    name: string;
    status: string;
    credit_balance: string;
    seats: number;
    member_count: number;
    active_members: number;
    requests: number;
    credits: string;
    last_active_at: string | null;
  }>(sql`
    SELECT t.id            AS team_id,
           t.name          AS name,
           t.status        AS status,
           t.credit_balance AS credit_balance,
           t.seats         AS seats,
           (SELECT count(*)::int FROM team_members m WHERE m.team_id = t.id) AS member_count,
           coalesce(u.active_members, 0) AS active_members,
           coalesce(u.requests, 0)       AS requests,
           coalesce(u.credits, 0)        AS credits,
           u.last_active_at              AS last_active_at
      FROM teams t
      LEFT JOIN (
            SELECT team_id,
                   count(*)::int                  AS requests,
                   count(DISTINCT user_id)::int   AS active_members,
                   sum(credits_charged)           AS credits,
                   max(created_at)                AS last_active_at
              FROM usage_records
             WHERE team_id IS NOT NULL
               AND created_at >= ${daysAgo(days).toISOString()}::timestamp
             GROUP BY team_id
           ) u ON u.team_id = t.id
     ORDER BY coalesce(u.credits, 0) DESC, t.name ASC
  `);

  return [...rows].map((r) => ({
    teamId: r.team_id,
    name: r.name,
    status: r.status,
    creditBalance: num(r.credit_balance),
    seats: Number(r.seats),
    memberCount: Number(r.member_count),
    activeMembers: Number(r.active_members),
    requests: Number(r.requests),
    credits: num(r.credits),
    lastActiveAt: r.last_active_at ? new Date(r.last_active_at) : null,
  }));
}

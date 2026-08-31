import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getLocale, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans, teams, user as userTable } from "@/db/schema";
import { formatNumber } from "@/lib/numbers";
import { getTeamStats } from "@/lib/team-stats";
import { TeamStats } from "@/components/teams/team-stats";

/**
 * Détail d'une équipe, côté administration.
 *
 * La figure est exactement celle que l'équipe voit dans son propre panneau :
 * deux rendus différents des mêmes chiffres finiraient par diverger, et une
 * discussion avec un client où chacun lit un nombre différent est ingérable.
 */

/** L'administration est en français ; les libellés sont donc écrits ici. */
const LABELS: Record<string, string> = {
  statsHeading: "Consommation",
  statsHint:
    "Seules les requêtes payées par la cagnotte de l’équipe. La consommation personnelle de ses membres n’entre pas dans ces chiffres.",
  statsEmpty: "Aucune consommation enregistrée.",
  statSpent: "Dépensé ce mois-ci",
  statRequests: "Requêtes ce mois-ci",
  statActiveMembers: "Membres actifs",
  statAvgCost: "Coût moyen par requête",
  statsActivity: "Activité (30 jours)",
  statsTrend: "Trajectoire mensuelle",
  statsSource: "Canal utilisé",
  statsByMember: "Par membre",
  statsByModel: "Par modèle",
  statsByModelHint: "Sur les 30 derniers jours.",
  statsIdle: "Sièges inactifs",
  statsIdleHint:
    "Ces membres n’ont rien consommé sur les 30 derniers jours. Un siège inutilisé reste facturé.",
  colMember: "Membre",
  colModel: "Modèle",
  colMonth: "Mois",
  colDay: "Jour",
  colSpent: "Consommé",
  colRequests: "Requêtes",
  colTokens: "Jetons",
  colCredits: "Crédits",
  colLastActive: "Dernière activité",
};

export default async function AdminTeamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const locale = await getLocale();
  setRequestLocale(locale);

  const [team] = await db
    .select({
      id: teams.id,
      name: teams.name,
      status: teams.status,
      seats: teams.seats,
      creditBalance: teams.creditBalance,
      currentPeriodEnd: teams.currentPeriodEnd,
      planName: plans.name,
      ownerEmail: userTable.email,
    })
    .from(teams)
    .leftJoin(plans, eq(teams.planId, plans.id))
    .innerJoin(userTable, eq(teams.ownerId, userTable.id))
    .where(eq(teams.id, id))
    .limit(1);

  if (!team) notFound();

  const stats = await getTeamStats(team.id);
  const day = { day: "numeric", month: "short" } as const;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/teams"
          className="text-sm text-muted underline-offset-2 hover:underline"
        >
          ← Toutes les équipes
        </Link>
        <h2 className="mt-2 text-xl font-semibold">{team.name}</h2>
        <p className="mt-1 text-sm text-muted">
          {team.ownerEmail} · {team.planName ?? "aucune offre"} · {team.status} ·{" "}
          {team.seats} siège{team.seats > 1 ? "s" : ""} · cagnotte{" "}
          {formatNumber(Number(team.creditBalance), locale, 2)}
          {team.currentPeriodEnd
            ? ` · renouvellement le ${team.currentPeriodEnd.toLocaleDateString(locale)}`
            : ""}
        </p>
      </div>

      <TeamStats
        labels={LABELS}
        spentThisMonth={formatNumber(stats.spentThisMonth, locale, 2)}
        requestsThisMonth={formatNumber(stats.requestsThisMonth, locale, 0)}
        activeMembersLabel={`${formatNumber(stats.totals.activeMembers, locale, 0)} / ${formatNumber(stats.memberCount, locale, 0)}`}
        avgCostLabel={formatNumber(stats.avgCreditsPerRequest, locale, 3)}
        byMember={stats.byMember.map((m) => ({
          userId: m.userId,
          name: m.name,
          email: m.email,
          spent: m.spent,
          spentLabel: formatNumber(m.spent, locale, 2),
          requests: m.requests,
          requestsLabel: formatNumber(m.requests, locale, 0),
          lastActiveLabel: m.lastActiveAt
            ? m.lastActiveAt.toLocaleDateString(locale, day)
            : "jamais",
        }))}
        byModel={stats.byModel.map((m) => ({
          modelId: m.modelId,
          requestsLabel: formatNumber(m.requests, locale, 0),
          tokensLabel: formatNumber(m.promptTokens + m.completionTokens, locale, 0),
          credits: m.credits,
          creditsLabel: formatNumber(m.credits, locale, 2),
        }))}
        byMonth={stats.byMonth.map((m) => {
          const [year, index] = m.month.split("-").map(Number);
          return {
            month: m.month,
            monthLabel: new Date(Date.UTC(year, index - 1, 1)).toLocaleDateString(locale, {
              month: "short",
              year: "2-digit",
              timeZone: "UTC",
            }),
            spent: m.spent,
            spentLabel: formatNumber(m.spent, locale, 2),
          };
        })}
        byDay={stats.byDay.map((d) => {
          const [year, month, date] = d.day.split("-").map(Number);
          return {
            day: d.day,
            dayLabel: new Date(Date.UTC(year, month - 1, date)).toLocaleDateString(locale, {
              ...day,
              timeZone: "UTC",
            }),
            requests: d.requests,
            creditsLabel: formatNumber(d.credits, locale, 2),
          };
        })}
        bySource={stats.bySource.map((s) => ({
          source: s.source,
          label: s.source === "api" ? "API" : "Chat",
          requests: s.requests,
          requestsLabel: formatNumber(s.requests, locale, 0),
        }))}
        idle={stats.idle.map((m) => ({
          userId: m.userId,
          name: m.name,
          email: m.email,
          joinedLabel: m.joinedAt.toLocaleDateString(locale, { ...day, year: "numeric" }),
        }))}
      />
    </div>
  );
}

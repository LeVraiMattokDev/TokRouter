import { asc, desc, eq, sql } from "drizzle-orm";
import { getLocale, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans, teamMembers, teams, user as userTable } from "@/db/schema";
import { formatNumber } from "@/lib/numbers";
import { isTeamActive } from "@/lib/teams";
import { AdminTeamsManager } from "@/components/admin/teams-manager";

export default async function AdminTeamsPage() {
  const locale = await getLocale();
  setRequestLocale(locale);

  const [rows, teamPlans] = await Promise.all([
    db
      .select({
        id: teams.id,
        name: teams.name,
        status: teams.status,
        seats: teams.seats,
        creditBalance: teams.creditBalance,
        currentPeriodEnd: teams.currentPeriodEnd,
        planId: teams.planId,
        planName: plans.name,
        ownerEmail: userTable.email,
        memberCount: sql<number>`count(${teamMembers.id})::int`,
        createdAt: teams.createdAt,
      })
      .from(teams)
      .leftJoin(plans, eq(teams.planId, plans.id))
      .innerJoin(userTable, eq(teams.ownerId, userTable.id))
      .leftJoin(teamMembers, eq(teamMembers.teamId, teams.id))
      .groupBy(teams.id, plans.name, userTable.email)
      .orderBy(desc(teams.createdAt)),
    // Seules les offres `kind = 'team'` peuvent être rattachées à une équipe.
    db
      .select({ id: plans.id, name: plans.name })
      .from(plans)
      .where(eq(plans.kind, "team"))
      .orderBy(asc(plans.sortOrder), asc(plans.priceCents)),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Équipes</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          Chaque équipe porte sa propre cagnotte de crédits, où puisent ses membres. Un
          ajustement manuel est tracé dans le ledger et dans le journal d’audit de
          l’équipe.
        </p>
      </div>
      <AdminTeamsManager
        teams={rows.map((r) => ({
          id: r.id,
          name: r.name,
          ownerEmail: r.ownerEmail,
          planId: r.planId,
          planName: r.planName,
          status: r.status,
          active: isTeamActive({ status: r.status, currentPeriodEnd: r.currentPeriodEnd }),
          seats: r.seats,
          memberCount: r.memberCount,
          balance: formatNumber(Number(r.creditBalance), locale, 2),
          createdAt: r.createdAt.toLocaleDateString(locale),
        }))}
        teamPlans={teamPlans}
      />
    </div>
  );
}

import { asc, desc, eq, sql } from "drizzle-orm";
import { getLocale, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { plans, teamApplications, teamMembers, teams, user as userTable } from "@/db/schema";
import { formatNumber } from "@/lib/numbers";
import { isTeamActive } from "@/lib/teams";
import { AdminTeamsManager } from "@/components/admin/teams-manager";
import { TeamApplicationsManager } from "@/components/admin/team-applications-manager";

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

  const applications = await db
    .select({
      id: teamApplications.id,
      companyName: teamApplications.companyName,
      companySize: teamApplications.companySize,
      requestedSeats: teamApplications.requestedSeats,
      website: teamApplications.website,
      contactName: teamApplications.contactName,
      useCase: teamApplications.useCase,
      status: teamApplications.status,
      reviewNote: teamApplications.reviewNote,
      createdAt: teamApplications.createdAt,
      applicantName: userTable.name,
      applicantEmail: userTable.email,
    })
    .from(teamApplications)
    .innerJoin(userTable, eq(teamApplications.userId, userTable.id))
    .orderBy(desc(teamApplications.createdAt))
    .limit(50);

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-semibold">Demandes d’ouverture</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          Une équipe ne s’ouvre pas en libre service. Accepter une demande crée l’équipe
          immédiatement, avec le candidat pour propriétaire.
        </p>
        <div className="mt-4">
          <TeamApplicationsManager
            applications={applications.map((a) => ({
              id: a.id,
              companyName: a.companyName,
              companySize: a.companySize,
              requestedSeats: a.requestedSeats,
              website: a.website,
              contactName: a.contactName,
              useCase: a.useCase,
              applicantName: a.applicantName,
              applicantEmail: a.applicantEmail,
              status: a.status as "pending" | "approved" | "rejected",
              reviewNote: a.reviewNote,
              createdAt: a.createdAt.toLocaleDateString(locale),
            }))}
            teamPlans={teamPlans}
          />
        </div>
      </div>

      <div>
        <h2 className="text-xl font-semibold">Équipes</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
          Chaque équipe porte sa propre cagnotte de crédits, où puisent ses membres. Un
          ajustement manuel est tracé dans le ledger et dans le journal d’audit de
          l’équipe.
        </p>
        <div className="mt-4">
          <AdminTeamsManager
            teams={rows.map((r) => ({
              id: r.id,
              name: r.name,
              ownerEmail: r.ownerEmail,
              planId: r.planId,
              planName: r.planName,
              status: r.status,
              active: isTeamActive({
                status: r.status,
                currentPeriodEnd: r.currentPeriodEnd,
              }),
              seats: r.seats,
              memberCount: r.memberCount,
              balance: formatNumber(Number(r.creditBalance), locale, 2),
              createdAt: r.createdAt.toLocaleDateString(locale),
            }))}
            teamPlans={teamPlans}
          />
        </div>
      </div>
    </div>
  );
}

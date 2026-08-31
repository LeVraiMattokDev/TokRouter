import type { Metadata } from "next";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { teamInvites, teamMembers, user as userTable } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { formatNumber } from "@/lib/numbers";
import { getSession } from "@/lib/session";
import { getMyTeamApplication } from "@/lib/team-actions";
import {
  getTeamMembership,
  isTeamActive,
  listTeamAudit,
  teamCan,
  type TeamRole,
} from "@/lib/teams";
import { getTeamStats } from "@/lib/team-stats";
import { getPricingConfig } from "@/lib/pricing";
import { TeamWorkspace } from "@/components/teams/team-workspace";
import { TeamStats } from "@/components/teams/team-stats";
import { TeamTopUp } from "@/components/teams/team-topup";
import { ApplyTeamForm } from "@/components/teams/apply-team-form";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/** « 2026-08 » → « août 26 », dans la langue de la page. */
function monthLabel(month: string, locale: string): string {
  const [year, index] = month.split("-").map(Number);
  if (!year || !index) return month;
  return new Date(Date.UTC(year, index - 1, 1)).toLocaleDateString(locale, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
}

/** « 2026-08-30 » → « 30 août », sans l'année : la fenêtre fait 30 jours. */
function dayLabel(day: string, locale: string): string {
  const [year, month, date] = day.split("-").map(Number);
  if (!year || !month || !date) return day;
  return new Date(Date.UTC(year, month - 1, date)).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export default async function TeamManagePage({
  searchParams,
}: {
  searchParams: Promise<{ topup?: string }>;
}) {
  const { topup } = await searchParams;
  const locale = await getLocale();
  setRequestLocale(locale);
  const session = await getSession();
  if (!session) redirect({ href: "/login", locale });

  const t = await getTranslations("teams");
  const userId = session!.user.id;
  const membership = await getTeamMembership(userId);

  // Pas encore d'équipe : on postule, ou on rejoint avec une invitation. Une
  // équipe ne s'ouvre plus en libre service — elle porte un abonnement facturé
  // au siège et une cagnotte partagée, son ouverture est une décision.
  if (!membership) {
    const application = await getMyTeamApplication(userId);
    return (
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">{t("title")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t("noTeamLead")}</p>
        </div>
        <ApplyTeamForm
          application={
            application
              ? {
                  status: application.status as "pending" | "approved" | "rejected",
                  companyName: application.companyName,
                  reviewNote: application.reviewNote,
                  createdAt: application.createdAt.toLocaleDateString(locale),
                }
              : null
          }
          labels={{
            applyHeading: t("applyHeading"),
            applyHint: t("applyHint"),
            applySubmit: t("applySubmit"),
            companyLabel: t("companyLabel"),
            companyPlaceholder: t("companyPlaceholder"),
            websiteLabel: t("websiteLabel"),
            websitePlaceholder: t("websitePlaceholder"),
            contactLabel: t("contactLabel"),
            contactPlaceholder: t("contactPlaceholder"),
            sizeLabel: t("sizeLabel"),
            sizePlaceholder: t("sizePlaceholder"),
            seatsLabel: t("seatsLabel"),
            seatsPlaceholder: t("seatsPlaceholder"),
            seatsHint: t("seatsHint"),
            useCaseLabel: t("useCaseLabel"),
            useCasePlaceholder: t("useCasePlaceholder"),
            pendingHeading: t("pendingHeading"),
            pendingHint: t("pendingHint"),
            rejectedHeading: t("rejectedHeading"),
            joinHeading: t("joinHeading"),
            joinHint: t("joinHint"),
            joinLink: t("joinLink"),
            errorGeneric: t("errorGeneric"),
            errorCompanyRequired: t("errorCompanyRequired"),
            errorUseCaseTooShort: t("errorUseCaseTooShort"),
            errorAlreadyPending: t("errorAlreadyPending"),
            errorAlreadyInATeam: t("errorAlreadyInATeam"),
          }}
        />
      </main>
    );
  }

  const canManageMembers = teamCan.manageMembers(membership.role);
  const canViewAudit = teamCan.viewAudit(membership.role);

  // La dépense par membre vient de `getTeamStats` : c'est la même requête que
  // celle qui alimente les statistiques, donc le tableau des membres et le
  // total affiché plus haut ne peuvent pas diverger.
  const [rawMembers, stats] = await Promise.all([
    db
      .select({
        userId: teamMembers.userId,
        name: userTable.name,
        email: userTable.email,
        role: teamMembers.role,
        monthlyCapCredits: teamMembers.monthlyCapCredits,
        joinedAt: teamMembers.createdAt,
      })
      .from(teamMembers)
      .innerJoin(userTable, eq(teamMembers.userId, userTable.id))
      .where(eq(teamMembers.teamId, membership.teamId))
      .orderBy(teamMembers.createdAt),
    getTeamStats(membership.teamId),
  ]);

  // Le ledger ne contient que ceux qui ont dépensé ; un membre sans dépense
  // doit quand même apparaître avec 0.
  const spendByMember = new Map(stats.byMember.map((m) => [m.userId, m.spent]));

  // Les invitations en attente ne sont montrées qu'à qui peut les gérer.
  const invites = canManageMembers
    ? await db
        .select({
          id: teamInvites.id,
          codePrefix: teamInvites.codePrefix,
          role: teamInvites.role,
          expiresAt: teamInvites.expiresAt,
          createdAt: teamInvites.createdAt,
        })
        .from(teamInvites)
        .where(
          and(
            eq(teamInvites.teamId, membership.teamId),
            isNull(teamInvites.usedAt),
            isNull(teamInvites.revokedAt),
          ),
        )
        .orderBy(desc(teamInvites.createdAt))
        .limit(20)
    : [];

  const audit = canViewAudit ? await listTeamAudit(membership.teamId, 40) : [];
  const topupConfig = await getPricingConfig();

  const statsPanel = (
    <TeamStats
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
          ? m.lastActiveAt.toLocaleDateString(locale, { day: "numeric", month: "short" })
          : t("neverActive"),
      }))}
      byDay={stats.byDay.map((d) => ({
        day: d.day,
        dayLabel: dayLabel(d.day, locale),
        requests: d.requests,
        creditsLabel: formatNumber(d.credits, locale, 2),
      }))}
      bySource={stats.bySource.map((s) => ({
        source: s.source,
        label: s.source === "api" ? t("sourceApi") : t("sourceWeb"),
        requests: s.requests,
        requestsLabel: formatNumber(s.requests, locale, 0),
      }))}
      idle={stats.idle.map((m) => ({
        userId: m.userId,
        name: m.name,
        email: m.email,
        joinedLabel: m.joinedAt.toLocaleDateString(locale, {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      }))}
      byModel={stats.byModel.map((m) => ({
        modelId: m.modelId,
        requestsLabel: formatNumber(m.requests, locale, 0),
        tokensLabel: formatNumber(m.promptTokens + m.completionTokens, locale, 0),
        credits: m.credits,
        creditsLabel: formatNumber(m.credits, locale, 2),
      }))}
      byMonth={stats.byMonth.map((m) => ({
        month: m.month,
        monthLabel: monthLabel(m.month, locale),
        spent: m.spent,
        spentLabel: formatNumber(m.spent, locale, 2),
      }))}
      labels={{
        statsHeading: t("statsHeading"),
        statActiveMembers: t("statActiveMembers"),
        statAvgCost: t("statAvgCost"),
        statsActivity: t("statsActivity"),
        statsSource: t("statsSource"),
        statsIdle: t("statsIdle"),
        statsIdleHint: t("statsIdleHint"),
        colLastActive: t("colLastActive"),
        colDay: t("colDay"),
        statsHint: t("statsHint"),
        statsEmpty: t("statsEmpty"),
        statSpent: t("statSpent"),
        statRequests: t("statRequests"),
        statsTrend: t("statsTrend"),
        statsByMember: t("statsByMember"),
        statsByModel: t("statsByModel"),
        statsByModelHint: t("statsByModelHint"),
        colMember: t("colMember"),
        colModel: t("colModel"),
        colMonth: t("colMonth"),
        colSpent: t("colSpent"),
        colRequests: t("colRequests"),
        colTokens: t("colTokens"),
        colCredits: t("colCredits"),
      }}
    />
  );

  const topUpPanel = teamCan.manageBilling(membership.role) ? (
    <TeamTopUp
      centsPerCredit={topupConfig.topupCentsPerCredit}
      minEuros={topupConfig.topupMinEuros}
      maxEuros={topupConfig.topupMaxEuros}
      success={topup === "success"}
      labels={{
        topupHeading: t("topupHeading"),
        topupHint: t("topupHint"),
        topupAmount: t("topupAmount"),
        topupRange: t("topupRange"),
        topupYouGet: t("topupYouGet"),
        topupSubmit: t("topupSubmit"),
        topupSuccess: t("topupSuccess"),
        genericError: t("genericError"),
        connectionError: t("connectionError"),
      }}
    />
  ) : null;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <TeamWorkspace
        stats={statsPanel}
        topUp={topUpPanel}
        team={{
          name: membership.teamName,
          role: membership.role,
          seats: membership.seats,
          balance: formatNumber(membership.creditBalance, locale, 2),
          balanceRaw: membership.creditBalance,
          planName: membership.planName,
          status: membership.status,
          active: isTeamActive(membership),
          currentPeriodEnd: membership.currentPeriodEnd
            ? membership.currentPeriodEnd.toLocaleDateString(locale)
            : null,
          spendFrom: membership.spendFrom,
        }}
        currentUserId={userId}
        members={rawMembers.map((m) => ({
          userId: m.userId,
          name: m.name,
          email: m.email,
          role: m.role as TeamRole,
          cap: m.monthlyCapCredits === null ? null : Number(m.monthlyCapCredits),
          capLabel:
            m.monthlyCapCredits === null
              ? null
              : formatNumber(Number(m.monthlyCapCredits), locale, 2),
          spentLabel: formatNumber(spendByMember.get(m.userId) ?? 0, locale, 2),
          joinedAt: m.joinedAt.toLocaleDateString(locale),
        }))}
        invites={invites.map((i) => ({
          id: i.id,
          codePrefix: i.codePrefix,
          role: i.role,
          expiresAt: i.expiresAt.toLocaleDateString(locale),
        }))}
        audit={audit.map((a) => ({
          id: a.id,
          action: a.action,
          target: a.target,
          at: a.createdAt.toLocaleString(locale),
        }))}
        labels={{
          title: t("title"),
          // Le nombre est résolu ici : « 1 sièges » se lisait sur toute
          // équipe qui vient d'être créée, c'est-à-dire toutes au départ.
          seats: t("seats", { count: membership.seats }),
          balance: t("balance"),
          plan: t("plan"),
          noPlan: t("noPlan"),
          status: t("status"),
          statusActive: t("statusActive"),
          statusInactive: t("statusInactive"),
          renewsOn: t("renewsOn"),
          membersHeading: t("membersHeading"),
          membersHint: t("membersHint"),
          colMember: t("colMember"),
          colRole: t("colRole"),
          colCap: t("colCap"),
          colSpent: t("colSpent"),
          colJoined: t("colJoined"),
          noCap: t("noCap"),
          setCap: t("setCap"),
          clearCap: t("clearCap"),
          capPlaceholder: t("capPlaceholder"),
          remove: t("remove"),
          removeConfirm: t("removeConfirm"),
          you: t("you"),
          roleOwner: t("roleOwner"),
          roleAdmin: t("roleAdmin"),
          roleMember: t("roleMember"),
          roleViewer: t("roleViewer"),
          invitesHeading: t("invitesHeading"),
          invitesHint: t("invitesHint"),
          inviteRole: t("inviteRole"),
          inviteCreate: t("inviteCreate"),
          inviteShownOnce: t("inviteShownOnce"),
          inviteCopy: t("inviteCopy"),
          inviteCopied: t("inviteCopied"),
          inviteExpires: t("inviteExpires"),
          inviteRevoke: t("inviteRevoke"),
          invitesEmpty: t("invitesEmpty"),
          auditHeading: t("auditHeading"),
          auditHint: t("auditHint"),
          auditEmpty: t("auditEmpty"),
          renameHeading: t("renameHeading"),
          rename: t("rename"),
          leaveHeading: t("leaveHeading"),
          leaveHint: t("leaveHint"),
          leave: t("leave"),
          leaveConfirm: t("leaveConfirm"),
          spendFromHeading: t("spendFromHeading"),
          spendFromHint: t("spendFromHint"),
          spendFromTeam: t("spendFromTeam"),
          spendFromTeamHint: t("spendFromTeamHint"),
          spendFromPersonal: t("spendFromPersonal"),
          spendFromPersonalHint: t("spendFromPersonalHint"),
          spendFromFallback: t("spendFromFallback"),
          errorGeneric: t("errorGeneric"),
          errorForbidden: t("errorForbidden"),
          errorOwnerCannotLeave: t("errorOwnerCannotLeave"),
        }}
        can={{
          manageMembers: canManageMembers,
          manageTeam: teamCan.manageTeam(membership.role),
          viewAudit: canViewAudit,
          inviteAdmin: membership.role === "owner",
        }}
      />
    </main>
  );
}

import type { Metadata } from "next";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import {
  creditTransactions,
  teamInvites,
  teamMembers,
  user as userTable,
} from "@/db/schema";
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
import { getPricingConfig } from "@/lib/pricing";
import { TeamWorkspace } from "@/components/teams/team-workspace";
import { TeamTopUp } from "@/components/teams/team-topup";
import { ApplyTeamForm } from "@/components/teams/apply-team-form";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Consommation du mois par membre, en une seule requête groupée.
 *
 * Appeler `monthlySpendForMember` par membre ferait N requêtes pour afficher
 * un tableau — le genre de détail qui ne se voit pas à trois membres et
 * devient visible à trente.
 */
async function monthlySpendByMember(teamId: string): Promise<Map<string, number>> {
  const start = new Date();
  const monthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const rows = await db
    .select({
      userId: creditTransactions.userId,
      spent: sql<string>`coalesce(sum(-${creditTransactions.amount}), 0)`,
    })
    .from(creditTransactions)
    .where(
      and(
        eq(creditTransactions.teamId, teamId),
        eq(creditTransactions.type, "usage"),
        gte(creditTransactions.createdAt, monthStart),
      ),
    )
    .groupBy(creditTransactions.userId);
  return new Map(rows.map((r) => [r.userId, Number(r.spent)]));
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

  const [rawMembers, spendByMember] = await Promise.all([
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
    monthlySpendByMember(membership.teamId),
  ]);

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

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <TeamWorkspace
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

      {teamCan.manageBilling(membership.role) && (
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
      )}
    </main>
  );
}

import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, isNull, not, or, sql } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { user, subscriptions, plans } from "@/db/schema";
import { UsersClient } from "@/components/admin/users-client";

const PAGE_SIZE = 30;

type UserWithSub = {
  id: string;
  name: string;
  email: string;
  role: string;
  creditBalance: string;
  createdAt: string;
  subStatus: string | null;
  subPlan: string | null;
  subPlanId: string | null;
  deletionScheduledFor: string | null;
  canRestore: boolean;
};

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; sub?: string; sort?: string; page?: string }>;
}) {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  const { q, role, sub, sort, page: pageParam } = await searchParams;
  const query = q?.trim() || "";
  const roleFilter = role === "admin" || role === "user" ? role : "all";
  const subFilter =
    sub === "active" || sub === "none" || sub === "inactive" ? sub : "all";
  const sortBy = sort === "oldest" || sort === "balance" ? sort : "newest";
  const page = Math.max(1, Number(pageParam) || 1);

  // Un utilisateur peut avoir plusieurs abonnements Stripe dans son historique
  // (résiliation puis nouvel abonnement) : on ne garde que le plus récent par
  // utilisateur pour éviter les doublons dans la liste.
  const latestSub = db
    .selectDistinctOn([subscriptions.userId], {
      userId: subscriptions.userId,
      status: subscriptions.status,
      planId: subscriptions.planId,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
    })
    .from(subscriptions)
    .orderBy(subscriptions.userId, desc(subscriptions.updatedAt))
    .as("latest_sub");

  const isActiveCondition = and(
    inArray(latestSub.status, ["active", "trialing"]),
    or(isNull(latestSub.currentPeriodEnd), gt(latestSub.currentPeriodEnd, new Date())),
  );

  const conditions = [
    query ? or(ilike(user.name, `%${query}%`), ilike(user.email, `%${query}%`)) : undefined,
    roleFilter !== "all" ? eq(user.role, roleFilter) : undefined,
    subFilter === "active" ? isActiveCondition : undefined,
    subFilter === "none" ? isNull(latestSub.userId) : undefined,
    subFilter === "inactive" ? and(isNotNull(latestSub.userId), not(isActiveCondition!)) : undefined,
  ].filter((c) => c !== undefined);
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const orderBy =
    sortBy === "oldest"
      ? [asc(user.createdAt)]
      : sortBy === "balance"
        ? [desc(user.creditBalance)]
        : [desc(user.createdAt)];

  const [rows, [{ n: total }]] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        creditBalance: user.creditBalance,
        createdAt: user.createdAt,
        subStatus: latestSub.status,
        subPlan: plans.name,
        subPlanId: latestSub.planId,
        deletionScheduledFor: user.deletionScheduledFor,
      })
      .from(user)
      .leftJoin(latestSub, eq(latestSub.userId, user.id))
      .leftJoin(plans, eq(plans.id, latestSub.planId))
      .where(where)
      .orderBy(...orderBy)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(user)
      .leftJoin(latestSub, eq(latestSub.userId, user.id))
      .where(where),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const allPlans = await db
    .select({ id: plans.id, name: plans.name })
    .from(plans)
    .orderBy(plans.name);

  const users: UserWithSub[] = rows.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    creditBalance: Number(u.creditBalance).toFixed(4),
    createdAt: u.createdAt.toLocaleDateString(locale),
    subStatus: u.subStatus,
    subPlan: u.subPlan,
    subPlanId: u.subPlanId,
    deletionScheduledFor: u.deletionScheduledFor?.toLocaleDateString(locale) ?? null,
    canRestore:
      u.deletionScheduledFor !== null && u.deletionScheduledFor > new Date(),
  }));

  return (
    <UsersClient
      users={users}
      plans={allPlans}
      filters={{ q: query, role: roleFilter, sub: subFilter, sort: sortBy }}
      pagination={{ page, totalPages, total }}
      labels={{
        searchUsers: t("searchUsers"),
        noUsers: t("noUsers"),
        role: t("role"),
        makeAdmin: t("makeAdmin"),
        adjustCredits: t("adjustCredits"),
        resetCredits: t("resetCredits"),
        subscription: t("subscription"),
        none: t("none"),
        editUser: t("editUser"),
        saveUser: t("saveUser"),
        cancel: t("cancel"),
        deleteUser: t("deleteUser"),
        deleteUserConfirm: t("deleteUserConfirm"),
        deletionScheduled: t("deletionScheduled", { date: "{date}" }),
        deletionExpired: t("deletionExpired"),
        restoreUser: t("restoreUser"),
        setPassword: t("setPassword"),
        setPasswordPrompt: t("setPasswordPrompt", { name: "{name}" }),
        setPasswordDone: t("setPasswordDone"),
        allRoles: t("allRoles"),
        allSubscriptions: t("allSubscriptions"),
        activeOnly: t("activeOnly"),
        inactiveOnly: t("inactiveOnly"),
        noSubOnly: t("noSubOnly"),
        sortNewest: t("sortNewest"),
        sortOldest: t("sortOldest"),
        sortBalance: t("sortBalance"),
        previous: t("previous"),
        next: t("next"),
        pageOf: t("pageOf", { page: "{page}", total: "{total}" }),
        resultsCount: t("resultsCount", { count: "{count}" }),
      }}
    />
  );
}

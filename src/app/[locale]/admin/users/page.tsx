import { desc, or, eq, ilike } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { user, subscriptions, plans } from "@/db/schema";
import { UsersClient } from "@/components/admin/users-client";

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
  searchParams: Promise<{ q?: string }>;
}) {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("admin");

  const { q } = await searchParams;
  const query = q?.trim() || "";

  // Build conditions
  const conditions = query
    ? or(
        ilike(user.name, `%${query}%`),
        ilike(user.email, `%${query}%`),
      )
    : undefined;

  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      creditBalance: user.creditBalance,
      createdAt: user.createdAt,
      subStatus: subscriptions.status,
      subPlan: plans.name,
      subPlanId: subscriptions.planId,
      deletionScheduledFor: user.deletionScheduledFor,
    })
    .from(user)
    .leftJoin(subscriptions, eq(subscriptions.userId, user.id))
    .leftJoin(plans, eq(plans.id, subscriptions.planId))
    .where(conditions)
    .orderBy(desc(user.createdAt));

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
      searchQuery={query}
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
      }}
    />
  );
}

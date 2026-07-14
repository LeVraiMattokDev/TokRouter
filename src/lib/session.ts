import { cache } from "react";
import { headers } from "next/headers";
import { eq, and, gt, or, isNull } from "drizzle-orm";
import { auth } from "./auth";
import { db } from "@/db";
import { subscriptions, user as userTable } from "@/db/schema";

export const getSession = cache(async () => {
  const currentSession = await auth.api.getSession({ headers: await headers() });
  if (!currentSession) return null;

  // Un compte dont la suppression est programmée est immédiatement hors ligne,
  // même si une nouvelle session a été créée après la révocation initiale.
  const [account] = await db
    .select({ deletionScheduledFor: userTable.deletionScheduledFor })
    .from(userTable)
    .where(eq(userTable.id, currentSession.user.id))
    .limit(1);

  if (!account || account.deletionScheduledFor) return null;
  return currentSession;
});

export async function requireUser() {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHORIZED");
  return session.user;
}

export async function isAdmin() {
  const session = await getSession();
  return session?.user.role === "admin";
}

export async function hasActiveSubscription(userId: string) {
  const rows = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        or(
          eq(subscriptions.status, "active"),
          eq(subscriptions.status, "trialing"),
        ),
        or(
          isNull(subscriptions.currentPeriodEnd),
          gt(subscriptions.currentPeriodEnd, new Date()),
        ),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function getUserWithBalance(userId: string) {
  const [u] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  return u;
}

export async function getUserSubscription(userId: string) {
  const [sub] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        or(
          eq(subscriptions.status, "active"),
          eq(subscriptions.status, "trialing"),
        ),
        or(
          isNull(subscriptions.currentPeriodEnd),
          gt(subscriptions.currentPeriodEnd, new Date()),
        ),
      ),
    )
    .limit(1);
  return sub ?? null;
}

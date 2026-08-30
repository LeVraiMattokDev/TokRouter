import { and, desc, gt, gte, lte, or, eq, isNotNull, lt, sql } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/db";
import {
  subscriptions,
  usageRecords,
  user,
  plans,
  creditClaimCodes,
  creditClaimRedemptions,
} from "@/db/schema";
import { daysAgo, daysFromNow } from "@/lib/dates";

export default async function AdminDashboardPage() {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  const since = daysAgo(30);
  const soon = daysFromNow(3);
  const now = new Date();

  const [
    [userCount],
    [subCount],
    [totals],
    [revenue],
    byModel,
    recentUsers,
    recentRedemptions,
    negativeBalances,
    expiringSoon,
  ] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(user),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(subscriptions)
      .where(
        or(
          eq(subscriptions.status, "active"),
          eq(subscriptions.status, "trialing"),
        ),
      ),
    db
      .select({
        credits: sql<string>`coalesce(sum(${usageRecords.creditsCharged}), 0)`,
        costUsd: sql<string>`coalesce(sum(${usageRecords.costUsd}), 0)`,
      })
      .from(usageRecords)
      .where(gte(usageRecords.createdAt, since)),
    // Revenue estimate: sum monthly price of active/trialing subs
    db
      .select({
        revenue: sql<string>`
            coalesce(sum(${plans.priceCents}::numeric / 100), 0)
          `,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(
        or(
          eq(subscriptions.status, "active"),
          eq(subscriptions.status, "trialing"),
        ),
      ),
    db
      .select({
        modelId: usageRecords.modelId,
        requests: sql<number>`count(*)::int`,
        promptTokens: sql<string>`sum(${usageRecords.promptTokens})`,
        completionTokens: sql<string>`sum(${usageRecords.completionTokens})`,
        credits: sql<string>`sum(${usageRecords.creditsCharged})`,
        costUsd: sql<string>`sum(${usageRecords.costUsd})`,
      })
      .from(usageRecords)
      .where(gte(usageRecords.createdAt, since))
      .groupBy(usageRecords.modelId)
      .orderBy(desc(sql`sum(${usageRecords.creditsCharged})`)),
    // Derniers inscrits
    db
      .select({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt })
      .from(user)
      .orderBy(desc(user.createdAt))
      .limit(5),
    // Derniers codes réclamés
    db
      .select({
        id: creditClaimRedemptions.id,
        userEmail: user.email,
        code: creditClaimCodes.code,
        credits: creditClaimCodes.credits,
        createdAt: creditClaimRedemptions.createdAt,
      })
      .from(creditClaimRedemptions)
      .innerJoin(user, eq(user.id, creditClaimRedemptions.userId))
      .innerJoin(creditClaimCodes, eq(creditClaimCodes.id, creditClaimRedemptions.codeId))
      .orderBy(desc(creditClaimRedemptions.createdAt))
      .limit(5),
    // Comptes à solde négatif (accès potentiellement bloqué)
    db
      .select({ id: user.id, name: user.name, email: user.email, creditBalance: user.creditBalance })
      .from(user)
      .where(lt(user.creditBalance, "0"))
      .orderBy(user.creditBalance)
      .limit(5),
    // Abonnements qui se terminent dans les 3 jours et ne seront pas reconduits
    db
      .select({
        id: subscriptions.id,
        userEmail: user.email,
        planName: plans.name,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
      })
      .from(subscriptions)
      .innerJoin(user, eq(user.id, subscriptions.userId))
      .leftJoin(plans, eq(plans.id, subscriptions.planId))
      .where(
        and(
          eq(subscriptions.cancelAtPeriodEnd, true),
          isNotNull(subscriptions.currentPeriodEnd),
          gt(subscriptions.currentPeriodEnd, now),
          lte(subscriptions.currentPeriodEnd, soon),
        ),
      )
      .orderBy(subscriptions.currentPeriodEnd)
      .limit(5),
  ]);

  const stats = [
    {
      label: t("totalUsers"),
      value: String(userCount.n),
      color: "bg-blue",
      icon: "US",
    },
    {
      label: t("activeSubscriptions"),
      value: String(subCount.n),
      color: "bg-green",
      icon: "SUB",
    },
    {
      label: t("creditsConsumed30d"),
      value: Number(totals.credits).toFixed(2),
      color: "bg-yellow",
      icon: "CR",
    },
    {
      label: t("providerCost30d"),
      value: `$${Number(totals.costUsd).toFixed(2)}`,
      color: "bg-pink",
      icon: "COST",
    },
    {
      label: t("revenueEstimate"),
      value: `€${Number(revenue.revenue).toFixed(2)}`,
      color: "bg-green",
      icon: "REV",
    },
  ];

  return (
    <div className="admin-dashboard-grid min-w-0 space-y-10">
      {/* Metric cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {stats.map((s) => (
          <div key={s.label} className={`nb-card p-4 ${s.color}`}>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-black tracking-wide text-muted" aria-hidden>
                {s.icon}
              </span>
              <p className="text-xs font-bold uppercase leading-tight">
                {s.label}
              </p>
            </div>
            <p className="mt-2 text-xl font-black truncate" title={s.value}>
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <section>
        <h2 className="font-black text-lg mb-4">{t("quickActions")}</h2>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/models" className="nb-btn bg-blue">
            {t("manageModels")}
          </Link>
          <Link href="/admin/plans" className="nb-btn bg-green">
            {t("managePlans")}
          </Link>
          <Link href="/admin/users" className="nb-btn bg-yellow">
            {t("manageUsers")}
          </Link>
          <Link href="/admin/claim-codes" className="nb-btn bg-pink">
            {t("claimCodes")}
          </Link>
          <Link href="/admin/docs" className="nb-btn">
            {t("documentation")}
          </Link>
        </div>
      </section>

      {/* À surveiller */}
      {(negativeBalances.length > 0 || expiringSoon.length > 0) && (
        <section>
          <h2 className="font-black text-lg mb-4">{t("attentionNeeded")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {negativeBalances.length > 0 && (
              <div className="nb-card p-4 bg-pink/20">
                <h3 className="font-black text-sm mb-2">{t("negativeBalances")}</h3>
                <ul className="space-y-1.5 text-sm">
                  {negativeBalances.map((u) => (
                    <li key={u.id} className="flex items-center justify-between gap-2">
                      <Link href={`/admin/users?q=${encodeURIComponent(u.email)}`} className="truncate underline decoration-2 font-medium">
                        {u.email}
                      </Link>
                      <span className="font-mono font-bold shrink-0">{Number(u.creditBalance).toFixed(4)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {expiringSoon.length > 0 && (
              <div className="nb-card p-4 bg-yellow/30">
                <h3 className="font-black text-sm mb-2">{t("expiringSoon")}</h3>
                <ul className="space-y-1.5 text-sm">
                  {expiringSoon.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2">
                      <Link href={`/admin/users?q=${encodeURIComponent(s.userEmail)}`} className="truncate underline decoration-2 font-medium">
                        {s.userEmail}
                      </Link>
                      <span className="text-xs text-muted shrink-0">
                        {s.planName ?? "—"} · {s.currentPeriodEnd?.toLocaleDateString(locale)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Activité récente */}
      <section>
        <h2 className="font-black text-lg mb-4">{t("recentActivity")}</h2>
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <div className="admin-activity-card nb-card p-4">
            <h3 className="font-black text-sm mb-2">{t("recentSignups")}</h3>
            {recentUsers.length === 0 ? (
              <p className="text-sm text-muted font-medium">—</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {recentUsers.map((u) => (
                  <li key={u.id} className="flex min-w-0 items-center justify-between gap-2">
                    <Link href={`/admin/users?q=${encodeURIComponent(u.email)}`} className="min-w-0 flex-1 truncate underline decoration-2 font-medium">
                      {u.name} <span className="text-muted font-normal">— {u.email}</span>
                    </Link>
                    <span className="text-xs text-muted shrink-0">{u.createdAt.toLocaleDateString(locale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="admin-activity-card nb-card p-4">
            <h3 className="font-black text-sm mb-2">{t("recentRedemptions")}</h3>
            {recentRedemptions.length === 0 ? (
              <p className="text-sm text-muted font-medium">—</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {recentRedemptions.map((r) => (
                  <li key={r.id} className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {r.userEmail} <span className="text-muted font-mono">({r.code})</span>
                    </span>
                    <span className="text-xs font-bold shrink-0">+{Number(r.credits).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Usage by model */}
      <section>
        <h2 className="font-black text-lg mb-4">{t("usageByModel")}</h2>
        <div className="nb-card p-5 overflow-x-auto">
          {byModel.length === 0 ? (
            <p className="text-sm text-muted font-medium">—</p>
          ) : (
            <>
              {/* Responsive: table on desktop */}
              <table className="hidden sm:table min-w-[680px] w-full text-sm">
                <thead>
                  <tr className="text-left border-b-2 border-ink">
                    <th className="py-2 font-black">{t("planName")}</th>
                    <th className="py-2 text-right font-black">
                      {t("requests")}
                    </th>
                    <th className="py-2 text-right font-black">Tokens in</th>
                    <th className="py-2 text-right font-black">Tokens out</th>
                    <th className="py-2 text-right font-black">Coût ($)</th>
                    <th className="py-2 text-right font-black">Crédits</th>
                  </tr>
                </thead>
                <tbody>
                  {byModel.map((m) => (
                    <tr
                      key={m.modelId}
                      className="border-b border-ink/20 hover:bg-yellow/20"
                    >
                      <td className="py-2 font-medium">{m.modelId}</td>
                      <td className="py-2 text-right tabular-nums">
                        {m.requests}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {Number(m.promptTokens).toLocaleString(locale)}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {Number(m.completionTokens).toLocaleString(locale)}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {Number(m.costUsd).toFixed(4)}
                      </td>
                      <td className="py-2 text-right font-bold tabular-nums">
                        {Number(m.credits).toFixed(4)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {/* Responsive: card layout on mobile */}
              <div className="grid gap-3 sm:hidden">
                {byModel.map((m) => (
                  <div
                    key={m.modelId}
                    className="nb-flat p-3 space-y-1.5"
                  >
                    <p className="font-bold text-sm break-all">{m.modelId}</p>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-xs">
                      <span className="text-muted">{t("requests")}</span>
                      <span className="text-right tabular-nums">
                        {m.requests}
                      </span>
                      <span className="text-muted">Tokens in</span>
                      <span className="text-right tabular-nums">
                        {Number(m.promptTokens).toLocaleString(locale)}
                      </span>
                      <span className="text-muted">Tokens out</span>
                      <span className="text-right tabular-nums">
                        {Number(m.completionTokens).toLocaleString(locale)}
                      </span>
                      <span className="text-muted">Coût ($)</span>
                      <span className="text-right tabular-nums">
                        {Number(m.costUsd).toFixed(4)}
                      </span>
                      <span className="text-muted font-bold">Crédits</span>
                      <span className="text-right font-bold tabular-nums">
                        {Number(m.credits).toFixed(4)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

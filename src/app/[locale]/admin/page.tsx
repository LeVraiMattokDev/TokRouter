import { desc, gte, or, eq, sql } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/db";
import { subscriptions, usageRecords, user, plans } from "@/db/schema";

export default async function AdminDashboardPage() {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("admin");
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const [[userCount], [subCount], [totals], [revenue], byModel] =
    await Promise.all([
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
    ]);

  const stats = [
    {
      label: t("totalUsers"),
      value: String(userCount.n),
      color: "bg-blue",
      icon: "👥",
    },
    {
      label: t("activeSubscriptions"),
      value: String(subCount.n),
      color: "bg-green",
      icon: "📋",
    },
    {
      label: t("creditsConsumed30d"),
      value: Number(totals.credits).toFixed(2),
      color: "bg-yellow",
      icon: "⚡",
    },
    {
      label: t("providerCost30d"),
      value: `$${Number(totals.costUsd).toFixed(2)}`,
      color: "bg-pink",
      icon: "💸",
    },
    {
      label: t("revenueEstimate"),
      value: `€${Number(revenue.revenue).toFixed(2)}`,
      color: "bg-green",
      icon: "💰",
    },
  ];

  return (
    <div className="space-y-10">
      {/* Metric cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {stats.map((s) => (
          <div key={s.label} className={`nb-card p-4 ${s.color}`}>
            <div className="flex items-center gap-2">
              <span className="text-lg leading-none" aria-hidden>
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

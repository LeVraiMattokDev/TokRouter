import { desc, gte, or, eq, sql, and } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/db";
import { subscriptions, usageRecords, user } from "@/db/schema";

export default async function AdminDashboardPage() {
  const locale = await getLocale();
  const t = await getTranslations("admin");
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);

  const [[userCount], [subCount], [totals], byModel] = await Promise.all([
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
      .where(and(gte(usageRecords.createdAt, since)))
      .groupBy(usageRecords.modelId)
      .orderBy(desc(sql`sum(${usageRecords.creditsCharged})`)),
  ]);

  const stats = [
    [t("totalUsers"), String(userCount.n), "bg-blue"],
    [t("activeSubscriptions"), String(subCount.n), "bg-green"],
    [t("creditsConsumed30d"), Number(totals.credits).toFixed(2), "bg-yellow"],
    [t("providerCost30d"), `$${Number(totals.costUsd).toFixed(2)}`, "bg-pink"],
  ] as const;

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
        {stats.map(([label, value, color]) => (
          <div key={label} className={`nb-card p-5 ${color}`}>
            <p className="text-xs font-bold uppercase">{label}</p>
            <p className="mt-1 text-2xl font-black">{value}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="font-black text-lg mb-4">{t("usageByModel")}</h2>
        <div className="nb-card p-5 overflow-x-auto">
          {byModel.length === 0 ? (
            <p className="text-sm text-muted font-medium">—</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b-2 border-ink">
                  <th className="py-2 font-black">Modèle</th>
                  <th className="py-2 text-right font-black">{t("requests")}</th>
                  <th className="py-2 text-right font-black">Tokens in</th>
                  <th className="py-2 text-right font-black">Tokens out</th>
                  <th className="py-2 text-right font-black">Coût ($)</th>
                  <th className="py-2 text-right font-black">Crédits</th>
                </tr>
              </thead>
              <tbody>
                {byModel.map((m) => (
                  <tr key={m.modelId} className="border-b border-ink/20">
                    <td className="py-2 font-medium">{m.modelId}</td>
                    <td className="py-2 text-right">{m.requests}</td>
                    <td className="py-2 text-right">
                      {Number(m.promptTokens).toLocaleString(locale)}
                    </td>
                    <td className="py-2 text-right">
                      {Number(m.completionTokens).toLocaleString(locale)}
                    </td>
                    <td className="py-2 text-right">
                      {Number(m.costUsd).toFixed(4)}
                    </td>
                    <td className="py-2 text-right font-bold">
                      {Number(m.credits).toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

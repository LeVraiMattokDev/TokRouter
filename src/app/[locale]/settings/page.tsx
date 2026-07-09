import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { apiKeys, plans, subscriptions, usageRecords } from "@/db/schema";
import { Link, redirect } from "@/i18n/navigation";
import { isDevMode } from "@/lib/dev-mode";
import { getSession, getUserWithBalance } from "@/lib/session";
import { getTopupCentsPerCredit } from "@/lib/settings";
import { ApiKeysManager } from "@/components/api-keys-manager";
import { BuyCredits } from "@/components/buy-credits";
import { PortalButton } from "@/components/portal-button";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ topup?: string }>;
}) {
  const locale = await getLocale();
  setRequestLocale(locale);
  const session = await getSession();
  if (!session) redirect({ href: "/login", locale });
  const userId = session!.user.id;

  const t = await getTranslations("settings");
  const { topup } = await searchParams;
  const user = await getUserWithBalance(userId);
  const centsPerCredit = await getTopupCentsPerCredit();

  const [sub] = await db
    .select({
      status: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      planName: plans.name,
    })
    .from(subscriptions)
    .leftJoin(plans, eq(subscriptions.planId, plans.id))
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);

  const keys = await db
    .select()
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId))
    .orderBy(desc(apiKeys.createdAt));

  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const usage = await db
    .select({
      modelId: usageRecords.modelId,
      requests: sql<number>`count(*)::int`,
      promptTokens: sql<number>`sum(${usageRecords.promptTokens})::bigint`,
      completionTokens: sql<number>`sum(${usageRecords.completionTokens})::bigint`,
      credits: sql<string>`sum(${usageRecords.creditsCharged})`,
    })
    .from(usageRecords)
    .where(
      and(eq(usageRecords.userId, userId), gte(usageRecords.createdAt, since)),
    )
    .groupBy(usageRecords.modelId)
    .orderBy(desc(sql`sum(${usageRecords.creditsCharged})`));

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  return (
    <div className="min-h-screen max-w-3xl mx-auto px-6 py-10 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black">{t("title")}</h1>
        <Link href="/chat" className="nb-btn bg-blue">
          ← Chat
        </Link>
      </div>

      <section className="nb-card p-6">
        <h2 className="font-black text-lg mb-4">{t("account")}</h2>
        <p className="text-sm font-medium">
          {user?.name} — <span className="text-muted">{user?.email}</span>
        </p>
        <p className="mt-3 text-sm font-medium">
          {t("balance")} :{" "}
          <span className="nb-tag bg-yellow">
            {Number(user?.creditBalance ?? 0).toFixed(4)}
          </span>
        </p>
      </section>

      <section className="nb-card bg-yellow p-6">
        <h2 className="font-black text-lg mb-1">{t("buyCredits")}</h2>
        <p className="text-sm font-medium mb-4">
          {t("buyCreditsDesc", { rate: (centsPerCredit / 100).toFixed(2) })}
        </p>
        <BuyCredits
          centsPerCredit={centsPerCredit}
          success={topup === "success"}
          labels={{
            amountLabel: t("amountLabel"),
            youGet: t("youGet", { credits: "{credits}" }),
            buy: t("buy"),
            topupSuccess: t("topupSuccess"),
          }}
        />
      </section>

      <section className="nb-card p-6">
        <h2 className="font-black text-lg mb-4">{t("subscription")}</h2>
        {sub ? (
          <div className="text-sm space-y-2 font-medium">
            <p>
              {sub.planName ?? "—"}{" "}
              <span className="nb-tag bg-green ml-2">{sub.status}</span>
            </p>
            {sub.currentPeriodEnd && (
              <p className="text-muted">
                {t("renewsOn")} :{" "}
                {sub.currentPeriodEnd.toLocaleDateString(locale)}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted font-medium">
            {t("noSubscription")}
          </p>
        )}
        <div className="mt-4">
          {isDevMode() ? (
            <p className="text-xs text-muted font-medium">
              {t("devModeNote")}
            </p>
          ) : (
            <PortalButton label={t("manageSubscription")} />
          )}
        </div>
      </section>

      <section id="api-keys" className="nb-card bg-pink p-6 scroll-mt-6">
        <h2 className="font-black text-lg mb-1">{t("apiKeys")}</h2>
        <p className="text-sm font-medium mb-3">
          {t("apiKeysDesc", { baseUrl: `${appUrl}/api/v1` })}
        </p>
        <div className="grid gap-3 mb-4">
          <div className="nb-flat p-3 overflow-x-auto">
            <p className="text-sm font-bold mb-2">{t("openaiSnippet")}</p>
            <pre className="text-xs font-mono leading-relaxed">
              {`OPENAI_API_KEY=sk-tok-...
OPENAI_BASE_URL=${appUrl}/api/v1`}
            </pre>
          </div>
          <div className="nb-flat p-3 overflow-x-auto">
            <p className="text-sm font-bold mb-2">{t("anthropicSnippet")}</p>
            <pre className="text-xs font-mono leading-relaxed">
              {`ANTHROPIC_BASE_URL=${appUrl}/api
ANTHROPIC_AUTH_TOKEN=sk-ant-tok-...
ANTHROPIC_MODEL=anthropic/claude-sonnet-4.5
claude`}
            </pre>
          </div>
        </div>
        <ApiKeysManager
          keys={keys.map((k) => ({
            id: k.id,
            name: k.name,
            format: k.format,
            prefix: k.keyPrefix,
            lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
            revoked: !!k.revokedAt,
          }))}
          labels={{
            createKey: t("createKey"),
            keyName: t("keyName"),
            keyCreated: t("keyCreated"),
            format: t("format"),
            openai: t("openai"),
            anthropic: t("anthropic"),
            revoke: t("revoke"),
            revoked: t("revoked"),
            lastUsed: t("lastUsed"),
            never: t("never"),
          }}
        />
      </section>

      <section className="nb-card p-6">
        <h2 className="font-black text-lg mb-1">{t("usage")}</h2>
        <p className="text-sm text-muted font-medium mb-4">{t("usageDesc")}</p>
        {usage.length === 0 ? (
          <p className="text-sm text-muted font-medium">—</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b-2 border-ink">
                  <th className="py-2 font-black">Modèle</th>
                  <th className="py-2 text-right font-black">Req.</th>
                  <th className="py-2 text-right font-black">{t("tokens")}</th>
                  <th className="py-2 text-right font-black">{t("cost")}</th>
                </tr>
              </thead>
              <tbody>
                {usage.map((u) => (
                  <tr key={u.modelId} className="border-b border-ink/20">
                    <td className="py-2 font-medium">{u.modelId}</td>
                    <td className="py-2 text-right">{u.requests}</td>
                    <td className="py-2 text-right">
                      {(
                        Number(u.promptTokens) + Number(u.completionTokens)
                      ).toLocaleString(locale)}
                    </td>
                    <td className="py-2 text-right font-bold">
                      {Number(u.credits).toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

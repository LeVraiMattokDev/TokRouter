import { formatNumber } from "@/lib/numbers";
import type { Metadata } from "next";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { apiKeys, plans, subscriptions, usageRecords } from "@/db/schema";
import { Link, redirect } from "@/i18n/navigation";
import { daysAgo } from "@/lib/dates";
import { isDevMode } from "@/lib/dev-mode";
import { getPricingConfig } from "@/lib/pricing";
import { getAccessStatus, getSession, getUserWithBalance } from "@/lib/session";
import { getTeamMembership } from "@/lib/teams";
import { ApiKeysManager } from "@/components/api-keys-manager";
import { BuyCredits } from "@/components/buy-credits";
import { CancelSubscriptionButton } from "@/components/cancel-subscription-button";
import { ClaimCodeForm } from "@/components/claim-code-form";
import { DeleteAccountButton } from "@/components/delete-account-button";
import { LogoutButton } from "@/components/logout-button";
import { PortalButton } from "@/components/portal-button";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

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
  const tTeams = await getTranslations("teams");
  const membership = await getTeamMembership(userId);
  const { topup } = await searchParams;
  const user = await getUserWithBalance(userId);
  const { topupCentsPerCredit: centsPerCredit, topupMinEuros, topupMaxEuros } =
    await getPricingConfig();
  const { isSubscribed, isPaying } = await getAccessStatus(userId);

  const [sub] = await db
    .select({
      status: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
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

  const since = daysAgo(30);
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
    <div className="min-h-screen max-w-3xl mx-auto px-4 py-6 sm:px-6 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">{t("title")}</h1>
          <p className="mt-1 text-sm font-medium text-muted">{user?.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/chat" className="nb-btn bg-blue">
            ← Chat
          </Link>
          <LogoutButton label={t("logout")} className="nb-btn" />
        </div>
      </div>

      <section className="nb-card bg-yellow p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-lg">{t("balance")}</h2>
            <p className="mt-1 text-sm font-medium">{t("balanceHint")}</p>
          </div>
          <p className="font-mono text-3xl font-semibold">
            {formatNumber(Number(user?.creditBalance ?? 0), locale, 4)}
          </p>
        </div>
      </section>

      <section className="nb-card p-5 sm:p-6">
        <h2 className="font-semibold text-lg mb-1">{t("claimCode")}</h2>
        <p className="text-sm font-medium mb-4">{t("claimCodeDesc")}</p>
        <ClaimCodeForm
          labels={{
            codePlaceholder: t("claimCodePlaceholder"),
            claim: t("claimCodeSubmit"),
            success: t("claimCodeSuccess", { credits: "{credits}" }),
            genericError: t("claimCodeError"),
          }}
        />
      </section>

      <section className="nb-card p-5 sm:p-6">
        <h2 className="font-semibold text-lg mb-1">{t("buyCredits")}</h2>
        <p className="text-sm font-medium mb-4">
          {t("buyCreditsDesc", { rate: (centsPerCredit / 100).toFixed(2) })}
        </p>
        {isSubscribed ? (
          <BuyCredits
            centsPerCredit={centsPerCredit}
            minEuros={topupMinEuros}
            maxEuros={topupMaxEuros}
            success={topup === "success"}
            labels={{
              amountLabel: t("amountLabel"),
              amountRange: t("amountRange", { min: topupMinEuros, max: topupMaxEuros }),
              youGet: t("youGet", { credits: "{credits}" }),
              buy: t("buy"),
              topupSuccess: t("topupSuccess"),
              genericError: t("genericError"),
              connectionError: t("connectionError"),
            }}
          />
        ) : (
          <div className="notice">
            <span>{t("buyCreditsRequireSub")}</span>
            <Link href="/pricing" className="nb-btn bg-blue">
              {t("choosePlan")}
            </Link>
          </div>
        )}
      </section>

      <section className="nb-card p-5 sm:p-6">
        <h2 className="font-semibold text-lg mb-4">{t("subscription")}</h2>
        {sub ? (
          <div className="text-sm space-y-2 font-medium">
            <p>
              {sub.planName ?? "—"}{" "}
              <span className={`nb-tag ml-2 ${sub.cancelAtPeriodEnd ? "bg-pink" : "bg-green"}`}>
                {sub.cancelAtPeriodEnd ? t("cancelled") : sub.status}
              </span>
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
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {sub && !sub.cancelAtPeriodEnd && (
            <CancelSubscriptionButton
              labels={{
                cancelSubscription: t("cancelSubscription"),
                cancelSubscriptionConfirm: t("cancelSubscriptionConfirm"),
                cancelSubscriptionExplain: t("cancelSubscriptionExplain"),
                back: t("cancelSubscriptionBack"),
                genericError: t("cancelSubscriptionError"),
                networkError: t("cancelSubscriptionNetworkError"),
              }}
            />
          )}
          {(!sub || sub.cancelAtPeriodEnd) && (
            <Link href="/pricing" className="nb-btn bg-blue">
              {t("choosePlan")}
            </Link>
          )}
          {isDevMode() ? (
            <p className="text-xs text-muted font-medium">
              {t("devModeNote")}
            </p>
          ) : (
            sub && <PortalButton label={t("manageSubscription")} />
          )}
        </div>
      </section>

      <section className="nb-card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-lg">{tTeams("settingsHeading")}</h2>
            <p className="mt-1 text-sm font-medium text-muted">
              {membership ? membership.teamName : tTeams("settingsHint")}
            </p>
          </div>
          <Link href="/teams/manage" className="nb-btn">
            {membership ? tTeams("settingsOpen") : tTeams("settingsCreate")}
          </Link>
        </div>
      </section>

      <section id="api-keys" className="nb-card p-5 sm:p-6 scroll-mt-6">
        <h2 className="font-semibold text-lg mb-1">{t("apiKeys")}</h2>
        {isPaying ? (
          <>
            <p className="text-sm font-medium mb-3">
              {t("apiKeysDesc", { baseUrl: `${appUrl}/api/v1` })}
            </p>
            <div className="grid gap-3 mb-4">
              <div className="nb-flat p-3 overflow-x-auto">
                <p className="text-sm font-medium mb-2">{t("openaiSnippet")}</p>
                <pre className="text-xs font-mono leading-relaxed">
                  {`OPENAI_API_KEY=sk-tok-...
OPENAI_BASE_URL=${appUrl}/api/v1`}
                </pre>
              </div>
              <div className="nb-flat p-3 overflow-x-auto">
                <p className="text-sm font-medium mb-2">{t("anthropicSnippet")}</p>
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
          </>
        ) : (
          <div className="notice">
            <span>{t("apiKeysRequireSub")}</span>
            <Link href="/pricing" className="nb-btn bg-blue">
              {t("choosePlan")}
            </Link>
          </div>
        )}
      </section>

      <section className="nb-card p-5 sm:p-6">
        <h2 className="font-semibold text-lg mb-1">{t("usage")}</h2>
        <p className="text-sm text-muted font-medium mb-4">{t("usageDesc")}</p>
        {usage.length === 0 ? (
          <p className="notice">{t("usageEmpty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-ink">
                  <th className="py-2 font-semibold">{t("model")}</th>
                  <th className="py-2 text-right font-semibold">{t("requests")}</th>
                  <th className="py-2 text-right font-semibold">{t("tokens")}</th>
                  <th className="py-2 text-right font-semibold">{t("cost")}</th>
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
                    <td className="py-2 text-right font-medium">
                      {Number(u.credits).toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="nb-card p-5 sm:p-6 border-red/40">
        <h2 className="font-semibold text-lg mb-1">{t("dangerZone")}</h2>
        <p className="text-sm text-muted font-medium mb-4">{t("deleteAccountDesc")}</p>
        <DeleteAccountButton
          labels={{
            deleteAccount: t("deleteAccount"),
            deleteAccountConfirm: t("deleteAccountConfirm"),
            deleteAccountExplain: t("deleteAccountExplain"),
            deleteAccountDone: t("deleteAccountDone"),
            deleteAccountBack: t("deleteAccountBack"),
            genericError: t("genericError"),
          }}
        />
      </section>
    </div>
  );
}

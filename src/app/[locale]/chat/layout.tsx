import { formatNumber } from "@/lib/numbers";
import type { Metadata } from "next";
import { desc, eq, and, gt, sql } from "drizzle-orm";
import {
  getLocale,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { db } from "@/db";
import { conversations, usageRecords } from "@/db/schema";
import { groupConversationsByDate } from "@/lib/dates";
import { getFreeTierMsgLimit } from "@/lib/settings";
import { Link, redirect } from "@/i18n/navigation";
import {
  getAccessStatus,
  getSession,
  getUserWithBalance,
} from "@/lib/session";
import { getTeamMembership, resolveSpendingAccount } from "@/lib/teams";
import { DeleteConversationButton } from "@/components/delete-conversation-button";
import { LogoutButton } from "@/components/logout-button";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  setRequestLocale(locale);

  const session = await getSession();
  if (!session) redirect({ href: "/login", locale });
  const userId = session!.user.id;
  const isAdmin = session!.user.role === "admin";
  const { isPaying } = await getAccessStatus(userId);

  const t = await getTranslations("chat");

  const tNav = await getTranslations("nav");
  const tSettings = await getTranslations("settings");
  const user = await getUserWithBalance(userId);
  // Raccourci vers le panneau d'équipe, seulement s'il y en a une.
  const membership = await getTeamMembership(userId);
  // Qui paie réellement : afficher « Version Gratuite » à quelqu'un dont
  // l'équipe paie serait faux, et l'inviterait à s'abonner pour rien.
  const funding = await resolveSpendingAccount(userId, isPaying);

  // La limite vient du réglage d'administration, jamais d'une constante : elle
  // était écrite « 5 » en dur ici alors que `checkFreeTierLimits` applique
  // `getFreeTierMsgLimit()`. Dès que l'admin changeait la valeur, le compteur
  // affiché et la limite réellement appliquée divergeaient — l'interface
  // annonçant des messages restants que le serveur refusait, ou l'inverse.
  const freeTierMsgLimit = await getFreeTierMsgLimit();
  let freeTierMsgsLeft = freeTierMsgLimit;
  if (funding.kind === "free") {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(usageRecords)
      .where(
        and(
          eq(usageRecords.userId, userId),
          gt(usageRecords.createdAt, startOfToday),
        ),
      );
    freeTierMsgsLeft = Math.max(0, freeTierMsgLimit - (row?.count ?? 0));
  }

  const convs = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      updatedAt: conversations.updatedAt,
    })
    .from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updatedAt))
    .limit(100);

  const conversationGroups = groupConversationsByDate(convs, {
    today: t("groupToday"),
    yesterday: t("groupYesterday"),
    last7Days: t("groupLast7Days"),
    older: t("groupOlder"),
  });

  return (
    <div className="h-full flex chat-layout-root app-workspace">
      {/* Mobile overlay */}
      <input type="checkbox" id="sidebar-toggle" className="peer hidden" />
      <label
        htmlFor="sidebar-toggle"
        className="fixed inset-0 bg-ink/30 z-30 hidden peer-checked:block lg:hidden"
      />

      <aside className="app-sidebar fixed lg:static inset-y-0 left-0 z-40 w-72 shrink-0 border-r border-ink bg-card flex flex-col -translate-x-full peer-checked:translate-x-0 lg:translate-x-0 transition-transform duration-200">
        {/* Le header marketing est masqué sur toute la largeur pendant le chat
            (voir globals.css) : sa navigation « Produits / Solutions / Tarifs »
            et son bouton « Ouvrir le chat » n'ont aucun sens dans l'espace de
            travail, et ils volaient 4 rem de hauteur utile. Le retour vers le
            site et le compte vivent donc ici, à toutes les tailles d'écran. */}
        <div className="app-sidebar-brand flex items-center justify-between gap-2 border-b border-ink p-3">
          <Link href="/" className="app-sidebar-home">
            ← TokRouter
          </Link>
        </div>
        <div className="app-sidebar-new p-3 border-b border-ink">
          <Link href="/chat" className="nb-btn bg-blue w-full">
            + {t("newChat")}
          </Link>
        </div>
        <nav aria-label={t("conversations")} className="app-conversation-nav flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {convs.length === 0 && (
            <p className="app-sidebar-empty">{t("noConversations")}</p>
          )}
          {conversationGroups.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 pb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((c) => (
                  <div
                    key={c.id}
                    className="app-conversation-row group flex items-center rounded-md border border-transparent hover:border-ink hover:bg-paper focus-within:border-ink focus-within:bg-paper"
                  >
                    <Link
                      href={`/chat/${c.id}`}
                      className="flex-1 truncate px-2.5 py-2 text-sm font-medium"
                    >
                      {c.title}
                    </Link>
                    <DeleteConversationButton conversationId={c.id} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="app-sidebar-footer border-t border-ink p-3 text-sm">
          {funding.kind === "team" && membership ? (
            <Link
              href="/teams/manage"
              className="app-quota-badge"
              title={membership.teamName}
            >
              <span>
                {t("teamPool")} :{" "}
                {formatNumber(membership.creditBalance, locale, 2)}
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          ) : funding.kind === "free" ? (
            <Link
              href="/pricing"
              className="app-quota-badge"
              title={t("freeTierTag")}
            >
              <span>{t("freeTierStatus", { count: freeTierMsgsLeft })}</span>
              <span aria-hidden="true">→</span>
            </Link>
          ) : (
            <Link
              href="/settings"
              className="app-quota-badge"
              title={tSettings("buyCredits")}
            >
              <span>
                {t("balance")} : {formatNumber(Number(user?.creditBalance ?? 0), locale, 2)}
              </span>
              <span aria-hidden="true">+</span>
            </Link>
          )}
          <nav aria-label={tNav("account")} className="app-sidebar-account">
            {membership && (
              <Link href="/teams/manage" title={membership.teamName}>
                {tNav("team")}
              </Link>
            )}
            <Link href="/settings">{tNav("settings")}</Link>
            {isAdmin && <Link href="/admin">{tNav("admin")}</Link>}
            <LogoutButton label={tNav("logout")} />
          </nav>
        </div>
      </aside>
      <main className="flex-1 min-w-0 h-full flex flex-col">{children}</main>
    </div>
  );
}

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
import { Link, redirect } from "@/i18n/navigation";
import {
  getAccessStatus,
  getSession,
  getUserWithBalance,
} from "@/lib/session";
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

  let freeTierMsgsLeft = 5;
  if (!isPaying) {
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
    freeTierMsgsLeft = Math.max(0, 5 - (row?.count ?? 0));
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

      <aside className="app-sidebar fixed lg:static inset-y-0 left-0 z-40 w-72 shrink-0 border-r-2 border-ink bg-card flex flex-col -translate-x-full peer-checked:translate-x-0 lg:translate-x-0 transition-transform duration-200">
        {/* Le header du site est masqué sur mobile pendant le chat (voir
            globals.css) : on replie sa navigation ici, uniquement visible
            sous le point de rupture lg où ce header disparaît. */}
        <nav
          aria-label={tNav("home")}
          className="app-sidebar-mobile-nav lg:hidden flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 border-ink p-3 text-xs font-bold"
        >
          <Link href="/" className="hover:bg-yellow px-1">
            {tNav("home")}
          </Link>
          <Link href="/pricing" className="hover:bg-yellow px-1">
            {tNav("pricing")}
          </Link>
          <Link href="/models" className="hover:bg-yellow px-1">
            {tNav("models")}
          </Link>
          <Link href="/docs" className="hover:bg-yellow px-1">
            {tNav("documentation")}
          </Link>
          <Link href="/discord" className="hover:bg-yellow px-1">
            {tNav("support")}
          </Link>
          <Link href="/settings" className="hover:bg-yellow px-1">
            {tNav("settings")}
          </Link>
          {isAdmin && (
            <Link href="/admin" className="hover:bg-yellow px-1">
              {tNav("admin")}
            </Link>
          )}
          <LogoutButton label={tNav("logout")} />
        </nav>
        <div className="app-sidebar-new p-3 border-b-2 border-ink">
          <Link href="/chat" className="nb-btn bg-blue w-full">
            + {t("newChat")}
          </Link>
        </div>
        <nav aria-label={t("conversations")} className="app-conversation-nav flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {convs.length === 0 && (
            <p className="text-xs text-muted text-center py-4 font-medium">
              {t("emptyTitle")}
            </p>
          )}
          {conversationGroups.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 pb-1.5 text-xs font-black uppercase tracking-wide text-muted">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.items.map((c) => (
                  <div
                    key={c.id}
                    className="app-conversation-row group flex items-center rounded-md border-2 border-transparent hover:border-ink hover:bg-paper focus-within:border-ink focus-within:bg-paper"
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
        <div className="app-sidebar-footer border-t-2 border-ink p-3 text-sm">
          {!isPaying ? (
            <Link
              href="/pricing"
              className="nb-flat bg-pink block px-2 py-2 text-center font-bold text-ink hover:bg-yellow"
              title={t("freeTierTag")}
            >
              {t("freeTierStatus", { count: freeTierMsgsLeft })}
            </Link>
          ) : (
            <Link
              href="/settings"
              className="nb-flat bg-yellow block px-2 py-2 text-center hover:bg-green"
              title={tSettings("buyCredits")}
            >
              {t("balance")} : {Number(user?.creditBalance ?? 0).toFixed(2)} +
            </Link>
          )}
        </div>
      </aside>
      <main className="flex-1 min-w-0 h-full flex flex-col">{children}</main>
    </div>
  );
}

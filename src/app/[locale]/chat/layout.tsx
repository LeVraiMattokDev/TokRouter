import { desc, eq } from "drizzle-orm";
import {
  getLocale,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { db } from "@/db";
import { conversations } from "@/db/schema";
import { Link, redirect } from "@/i18n/navigation";
import {
  getSession,
  getUserWithBalance,
  hasActiveSubscription,
} from "@/lib/session";
import { LogoutButton } from "@/components/logout-button";
import { DeleteConversationButton } from "@/components/delete-conversation-button";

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
  if (!(await hasActiveSubscription(userId))) {
    redirect({ href: "/subscribe", locale });
  }

  const t = await getTranslations("chat");
  const tNav = await getTranslations("nav");
  const tSettings = await getTranslations("settings");
  const user = await getUserWithBalance(userId);

  const convs = await db
    .select({
      id: conversations.id,
      title: conversations.title,
    })
    .from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updatedAt))
    .limit(100);

  return (
    <div className="h-screen flex">
      <aside className="w-64 shrink-0 border-r-2 border-ink bg-card flex flex-col">
        <div className="p-3 border-b-2 border-ink">
          <span className="block text-center font-black text-sm mb-3 pt-1">
            Tok<span className="bg-yellow px-0.5">Router</span>
          </span>
          <Link href="/chat" className="nb-btn bg-blue w-full">
            + {t("newChat")}
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
          {convs.map((c) => (
            <div
              key={c.id}
              className="group flex items-center rounded-md border-2 border-transparent hover:border-ink hover:bg-paper"
            >
              <Link
                href={`/chat/${c.id}`}
                className="flex-1 truncate px-2.5 py-1.5 text-sm font-medium"
              >
                {c.title}
              </Link>
              <DeleteConversationButton conversationId={c.id} />
            </div>
          ))}
        </nav>
        <div className="border-t-2 border-ink p-3 space-y-3 text-sm">
          <Link
            href="/settings"
            className="nb-tag bg-yellow block text-center hover:-rotate-1"
            title={tSettings("buyCredits")}
          >
            {t("balance")} : {Number(user?.creditBalance ?? 0).toFixed(2)} +
          </Link>
          <div className="flex items-center justify-between font-bold">
            <Link href="/settings" className="hover:bg-yellow px-1">
              {tNav("settings")}
            </Link>
            {session!.user.role === "admin" && (
              <Link href="/admin" className="hover:bg-green px-1">
                {tNav("admin")}
              </Link>
            )}
            <LogoutButton label={tNav("logout")} />
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}

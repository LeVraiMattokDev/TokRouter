import { desc } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { UserRow } from "@/components/admin/user-row";

export default async function AdminUsersPage() {
  const locale = await getLocale();
  const t = await getTranslations("admin");
  const users = await db.select().from(user).orderBy(desc(user.createdAt));

  return (
    <div className="nb-card p-3 overflow-x-auto sm:p-5">
      <table className="min-w-[680px] w-full text-sm">
        <thead>
          <tr className="text-left border-b-2 border-ink">
            <th className="py-2 font-black">Email</th>
            <th className="py-2 font-black">{t("role")}</th>
            <th className="py-2 text-right font-black">Crédits</th>
            <th className="py-2 text-right font-black">Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <UserRow
              key={u.id}
              user={{
                id: u.id,
                name: u.name,
                email: u.email,
                role: u.role,
                creditBalance: Number(u.creditBalance).toFixed(4),
                createdAt: u.createdAt.toLocaleDateString(locale),
              }}
              labels={{
                makeAdmin: t("makeAdmin"),
                adjustCredits: t("adjustCredits"),
              }}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

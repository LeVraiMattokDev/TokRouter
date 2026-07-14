"use client";

import { useRouter } from "@/i18n/navigation";
import { UserRow } from "@/components/admin/user-row";

type UserWithSub = {
  id: string;
  name: string;
  email: string;
  role: string;
  creditBalance: string;
  createdAt: string;
  subStatus: string | null;
  subPlan: string | null;
  subPlanId: string | null;
  deletionScheduledFor: string | null;
  canRestore: boolean;
};

type Labels = {
  searchUsers: string;
  noUsers: string;
  role: string;
  makeAdmin: string;
  adjustCredits: string;
  resetCredits: string;
  subscription: string;
  none: string;
  editUser: string;
  saveUser: string;
  cancel: string;
  deleteUser: string;
  deleteUserConfirm: string;
  deletionScheduled: string;
  deletionExpired: string;
  restoreUser: string;
};

export function UsersClient({
  users,
  plans,
  searchQuery,
  labels,
}: {
  users: UserWithSub[];
  plans: { id: string; name: string }[];
  searchQuery: string;
  labels: Labels;
}) {
  const router = useRouter();

  return (
    <div className="space-y-4">
      {/* Search */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get("q") as string;
          const params = new URLSearchParams();
          if (q.trim()) params.set("q", q.trim());
          router.push(`/admin/users?${params.toString()}`);
        }}
        className="flex gap-3"
      >
        <input
          name="q"
          defaultValue={searchQuery}
          placeholder={labels.searchUsers}
          className="nb-input flex-1 max-w-sm"
        />
        <button type="submit" className="nb-btn bg-blue">
          🔍
        </button>
        {searchQuery && (
          <button
            type="button"
            className="nb-btn"
            onClick={() => router.push("/admin/users")}
          >
            ✕
          </button>
        )}
      </form>

      {users.length === 0 ? (
        <div className="nb-card p-8 text-center">
          <p className="text-muted font-bold">{labels.noUsers}</p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden sm:block nb-card p-3 overflow-x-auto sm:p-5">
            <table className="min-w-[800px] w-full text-sm">
              <thead>
                <tr className="text-left border-b-2 border-ink">
                  <th className="py-2 font-black">Email</th>
                  <th className="py-2 font-black">{labels.role}</th>
                  <th className="py-2 font-black">{labels.subscription}</th>
                  <th className="py-2 text-right font-black">Crédits</th>
                  <th className="py-2 text-right font-black">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <UserRow
                    key={u.id}
                    presentation="table"
                    user={u}
                    plans={plans}
                    labels={{
                      makeAdmin: labels.makeAdmin,
                      adjustCredits: labels.adjustCredits,
                      resetCredits: labels.resetCredits,
                      none: labels.none,
                      editUser: labels.editUser,
                      saveUser: labels.saveUser,
                      cancel: labels.cancel,
                      deleteUser: labels.deleteUser,
                      deleteUserConfirm: labels.deleteUserConfirm,
                      deletionScheduled: labels.deletionScheduled,
                      deletionExpired: labels.deletionExpired,
                      restoreUser: labels.restoreUser,
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="grid gap-3 sm:hidden">
            {users.map((u) => (
              <UserRow
                key={u.id}
                presentation="card"
                user={u}
                plans={plans}
                labels={{
                  makeAdmin: labels.makeAdmin,
                  adjustCredits: labels.adjustCredits,
                  resetCredits: labels.resetCredits,
                  none: labels.none,
                  editUser: labels.editUser,
                  saveUser: labels.saveUser,
                  cancel: labels.cancel,
                  deleteUser: labels.deleteUser,
                  deleteUserConfirm: labels.deleteUserConfirm,
                  deletionScheduled: labels.deletionScheduled,
                  deletionExpired: labels.deletionExpired,
                  restoreUser: labels.restoreUser,
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

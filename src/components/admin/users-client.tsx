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

type Filters = { q: string; role: string; sub: string; sort: string };
type Pagination = { page: number; totalPages: number; total: number };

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
  setPassword: string;
  setPasswordPrompt: string;
  setPasswordDone: string;
  allRoles: string;
  allSubscriptions: string;
  activeOnly: string;
  inactiveOnly: string;
  noSubOnly: string;
  sortNewest: string;
  sortOldest: string;
  sortBalance: string;
  previous: string;
  next: string;
  pageOf: string;
  resultsCount: string;
};

function buildQuery(next: Partial<Filters & { page: number }>, base: Filters, page: number) {
  const merged = { ...base, page, ...next };
  const params = new URLSearchParams();
  if (merged.q) params.set("q", merged.q);
  if (merged.role !== "all") params.set("role", merged.role);
  if (merged.sub !== "all") params.set("sub", merged.sub);
  if (merged.sort !== "newest") params.set("sort", merged.sort);
  if (merged.page > 1) params.set("page", String(merged.page));
  const qs = params.toString();
  return `/admin/users${qs ? `?${qs}` : ""}`;
}

export function UsersClient({
  users,
  plans,
  filters,
  pagination,
  labels,
}: {
  users: UserWithSub[];
  plans: { id: string; name: string }[];
  filters: Filters;
  pagination: Pagination;
  labels: Labels;
}) {
  const router = useRouter();

  function navigate(next: Partial<Filters & { page: number }>) {
    router.push(buildQuery(next, filters, next.page !== undefined ? next.page : 1));
  }

  return (
    <div className="space-y-4">
      {/* Search + filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = new FormData(e.currentTarget).get("q") as string;
            navigate({ q: q.trim() });
          }}
          className="flex gap-2 flex-1 min-w-0"
        >
          <input
            name="q"
            defaultValue={filters.q}
            placeholder={labels.searchUsers}
            className="nb-input flex-1 min-w-0 max-w-sm"
          />
          <button type="submit" className="nb-btn bg-blue shrink-0">
            🔍
          </button>
          {filters.q && (
            <button
              type="button"
              className="nb-btn shrink-0"
              onClick={() => navigate({ q: "" })}
            >
              ✕
            </button>
          )}
        </form>
        <select
          value={filters.role}
          onChange={(e) => navigate({ role: e.target.value })}
          className="nb-input text-sm font-bold py-1.5 cursor-pointer"
        >
          <option value="all">{labels.allRoles}</option>
          <option value="admin">admin</option>
          <option value="user">user</option>
        </select>
        <select
          value={filters.sub}
          onChange={(e) => navigate({ sub: e.target.value })}
          className="nb-input text-sm font-bold py-1.5 cursor-pointer"
        >
          <option value="all">{labels.allSubscriptions}</option>
          <option value="active">{labels.activeOnly}</option>
          <option value="inactive">{labels.inactiveOnly}</option>
          <option value="none">{labels.noSubOnly}</option>
        </select>
        <select
          value={filters.sort}
          onChange={(e) => navigate({ sort: e.target.value })}
          className="nb-input text-sm font-bold py-1.5 cursor-pointer"
        >
          <option value="newest">{labels.sortNewest}</option>
          <option value="oldest">{labels.sortOldest}</option>
          <option value="balance">{labels.sortBalance}</option>
        </select>
      </div>

      <p className="text-xs font-bold text-muted">
        {labels.resultsCount.replace("{count}", String(pagination.total))}
      </p>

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
                      setPassword: labels.setPassword,
                      setPasswordPrompt: labels.setPasswordPrompt,
                      setPasswordDone: labels.setPasswordDone,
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
                  setPassword: labels.setPassword,
                  setPasswordPrompt: labels.setPasswordPrompt,
                  setPasswordDone: labels.setPasswordDone,
                }}
              />
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => navigate({ page: pagination.page - 1 })}
                className="nb-btn px-3 py-1.5 text-xs disabled:opacity-40"
              >
                ← {labels.previous}
              </button>
              <span className="text-xs font-bold">
                {labels.pageOf
                  .replace("{page}", String(pagination.page))
                  .replace("{total}", String(pagination.totalPages))}
              </span>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => navigate({ page: pagination.page + 1 })}
                className="nb-btn px-3 py-1.5 text-xs disabled:opacity-40"
              >
                {labels.next} →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

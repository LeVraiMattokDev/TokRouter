"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  createTeamInviteAction,
  leaveTeamAction,
  removeMemberAction,
  renameTeamAction,
  revokeTeamInviteAction,
  setMemberCapAction,
  setMemberRoleAction,
  setSpendFromAction,
} from "@/lib/team-actions";
import { isTeamRole, type SpendPreference, type TeamRole } from "@/lib/team-roles";

type Member = {
  userId: string;
  name: string;
  email: string;
  role: TeamRole;
  cap: number | null;
  capLabel: string | null;
  spentLabel: string;
  joinedAt: string;
};

type Invite = { id: string; codePrefix: string; role: string; expiresAt: string };
type AuditRow = { id: string; action: string; target: string | null; at: string };

type Labels = Record<string, string>;

type Capabilities = {
  manageMembers: boolean;
  manageTeam: boolean;
  viewAudit: boolean;
  inviteAdmin: boolean;
};

/**
 * Panneau d'équipe.
 *
 * Quatre groupes, dans cet ordre : l'état de l'équipe (solde, plan, recharge),
 * puis les statistiques, puis les membres et invitations, puis les réglages.
 * `stats` et `topUp` sont des emplacements : la page décide de leur contenu,
 * ce composant décide seulement de leur place dans la lecture.
 */
export function TeamWorkspace({
  team,
  members,
  invites,
  audit,
  labels,
  can,
  currentUserId,
  stats,
  topUp,
}: {
  team: {
    name: string;
    role: TeamRole;
    seats: number;
    balance: string;
    balanceRaw: number;
    planName: string | null;
    status: string;
    active: boolean;
    currentPeriodEnd: string | null;
    spendFrom: SpendPreference;
  };
  members: Member[];
  invites: Invite[];
  audit: AuditRow[];
  labels: Labels;
  can: Capabilities;
  currentUserId: string;
  stats?: ReactNode;
  topUp?: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold sm:text-3xl">{team.name}</h1>
        <p className="text-sm text-muted">
          {roleLabel(labels, team.role)} · {labels.seats}
        </p>
      </header>

      <section className="nb-card grid gap-4 p-5 sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
            {labels.balance}
          </p>
          {/* L'accent porte la valeur monétaire : c'est son seul rôle ici. */}
          <p className="mt-1 font-mono text-2xl font-medium text-accent">{team.balance}</p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
            {labels.plan}
          </p>
          <p className="mt-1 text-sm font-medium">{team.planName ?? labels.noPlan}</p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
            {labels.status}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm font-medium">
            <span className={`nb-tag text-xs ${team.active ? "bg-green" : ""}`}>
              {team.active ? labels.statusActive : labels.statusInactive}
            </span>
            {team.currentPeriodEnd && (
              <span className="text-xs text-muted">
                {labels.renewsOn} {team.currentPeriodEnd}
              </span>
            )}
          </p>
        </div>
      </section>

      {topUp}

      {stats}

      <MembersSection
        members={members}
        labels={labels}
        can={can}
        currentUserId={currentUserId}
      />

      {can.manageMembers && <InvitesSection invites={invites} labels={labels} can={can} />}

      {/* Réglages. Un `viewer` ne peut rien dépenser : lui proposer de choisir
          un fonds serait un réglage sans effet, on ne l'affiche donc pas. */}
      {team.role !== "viewer" && (
        <SpendFromSection current={team.spendFrom} labels={labels} />
      )}

      {can.viewAudit && <AuditSection audit={audit} labels={labels} />}

      {can.manageTeam ? (
        <RenameSection name={team.name} labels={labels} />
      ) : (
        <LeaveSection labels={labels} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

/**
 * Choix du fonds.
 *
 * Le point à faire passer : ce réglage désigne qui paie **d'habitude**. L'autre
 * fonds reste un repli — il ne bloque jamais quelqu'un qui a de quoi payer
 * autrement. Sans cette phrase, le choix se lit comme une restriction.
 */
function SpendFromSection({ current, labels }: { current: SpendPreference; labels: Labels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState<SpendPreference>(current);

  async function choose(next: SpendPreference) {
    if (next === value || busy) return;
    const previous = value;
    setValue(next);
    setBusy(true);
    setError(null);
    try {
      await setSpendFromAction(next);
      router.refresh();
    } catch {
      setValue(previous);
      setError(labels.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  const options: { key: SpendPreference; title: string; hint: string }[] = [
    { key: "team", title: labels.spendFromTeam, hint: labels.spendFromTeamHint },
    { key: "personal", title: labels.spendFromPersonal, hint: labels.spendFromPersonalHint },
  ];

  return (
    <section className="nb-card p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{labels.spendFromHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.spendFromHint}</p>
      </div>

      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
        <legend className="sr-only">{labels.spendFromHeading}</legend>
        {options.map((option) => {
          const selected = value === option.key;
          return (
            <label
              key={option.key}
              className={`nb-flat cursor-pointer p-4 ${
                selected ? "border-accent bg-accent-wash" : ""
              }`}
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="spend-from"
                  value={option.key}
                  checked={selected}
                  onChange={() => void choose(option.key)}
                  className="accent-[var(--accent)]"
                />
                <span className="text-sm font-medium">{option.title}</span>
              </span>
              <span className="mt-1.5 block text-xs leading-relaxed text-muted">
                {option.hint}
              </span>
            </label>
          );
        })}
      </fieldset>

      <p className="mt-3 text-xs leading-relaxed text-muted">{labels.spendFromFallback}</p>

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-red">
          {error}
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function MembersSection({
  members,
  labels,
  can,
  currentUserId,
}: {
  members: Member[];
  labels: Labels;
  can: Capabilities;
  currentUserId: string;
}) {
  return (
    <section className="nb-card p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{labels.membersHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.membersHint}</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-ink text-left">
              <th className="py-2 font-semibold">{labels.colMember}</th>
              <th className="py-2 font-semibold">{labels.colRole}</th>
              <th className="py-2 text-right font-semibold">{labels.colSpent}</th>
              <th className="py-2 text-right font-semibold">{labels.colCap}</th>
              <th className="py-2 text-right font-semibold">{labels.colJoined}</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <MemberRow
                key={m.userId}
                member={m}
                labels={labels}
                can={can}
                isSelf={m.userId === currentUserId}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MemberRow({
  member,
  labels,
  can,
  isSelf,
}: {
  member: Member;
  labels: Labels;
  can: Capabilities;
  isSelf: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capDraft, setCapDraft] = useState(member.cap === null ? "" : String(member.cap));

  // Le propriétaire ne se gère pas depuis ce tableau, et personne ne s'y
  // modifie soi-même : le serveur refuse les deux, l'écran ne les propose donc
  // pas non plus.
  const editable = can.manageMembers && !isSelf && member.role !== "owner";

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      router.refresh();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setError(code === "FORBIDDEN" ? labels.errorForbidden : labels.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  return (
    <tr className="border-b border-ink/20 align-top">
      <td className="py-2.5 pr-3">
        <p className="font-medium">
          {member.name}
          {isSelf && <span className="ml-1.5 text-xs text-muted">({labels.you})</span>}
        </p>
        <p className="text-xs text-muted">{member.email}</p>
        {error && (
          <p role="alert" className="mt-1 text-xs font-medium text-red">
            {error}
          </p>
        )}
      </td>
      <td className="py-2.5 pr-3">
        {editable ? (
          <select
            value={member.role}
            disabled={busy}
            aria-label={labels.colRole}
            onChange={(e) => void run(() => setMemberRoleAction(member.userId, e.target.value))}
            className="nb-input text-xs"
          >
            <option value="admin">{labels.roleAdmin}</option>
            <option value="member">{labels.roleMember}</option>
            <option value="viewer">{labels.roleViewer}</option>
          </select>
        ) : (
          <span className="nb-tag text-xs">{roleLabel(labels, member.role)}</span>
        )}
      </td>
      <td className="py-2.5 pr-3 text-right font-mono">{member.spentLabel}</td>
      <td className="py-2.5 pr-3 text-right">
        {editable ? (
          <div className="flex items-center justify-end gap-1.5">
            <input
              value={capDraft}
              onChange={(e) => setCapDraft(e.target.value)}
              placeholder={labels.capPlaceholder}
              inputMode="decimal"
              aria-label={labels.colCap}
              className="nb-input w-24 text-right font-mono text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  setMemberCapAction(
                    member.userId,
                    capDraft.trim() === "" ? null : Number(capDraft),
                  ),
                )
              }
              className="nb-btn px-2 py-1 text-xs disabled:opacity-50"
            >
              {capDraft.trim() === "" ? labels.clearCap : labels.setCap}
            </button>
          </div>
        ) : (
          <span className="font-mono text-xs">{member.capLabel ?? labels.noCap}</span>
        )}
      </td>
      <td className="py-2.5 text-right">
        <div className="flex flex-col items-end gap-1.5">
          <span className="text-xs text-muted">{member.joinedAt}</span>
          {editable && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(labels.removeConfirm)) return;
                void run(() => removeMemberAction(member.userId));
              }}
              className="nb-btn bg-pink px-2 py-1 text-xs disabled:opacity-50"
            >
              {labels.remove}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------

/**
 * Traduction d'un rôle, au niveau du module : le tableau des membres et la
 * liste des invitations l'utilisent tous les deux, et une seconde copie
 * finirait par afficher deux vocabulaires différents pour le même rôle.
 */
function roleLabel(labels: Labels, role: TeamRole): string {
  return {
    owner: labels.roleOwner,
    admin: labels.roleAdmin,
    member: labels.roleMember,
    viewer: labels.roleViewer,
  }[role];
}

function InvitesSection({
  invites,
  labels,
  can,
}: {
  invites: Invite[];
  labels: Labels;
  can: Capabilities;
}) {
  const router = useRouter();
  const [role, setRole] = useState("member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freshCode, setFreshCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const { code } = await createTeamInviteAction(role);
      setFreshCode(code);
      router.refresh();
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      setError(code === "FORBIDDEN" ? labels.errorForbidden : labels.errorGeneric);
    } finally {
      setBusy(false);
    }
  }

  const link =
    freshCode && typeof window !== "undefined"
      ? `${window.location.origin}/teams/join?code=${encodeURIComponent(freshCode)}`
      : freshCode;

  return (
    <section className="nb-card p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{labels.invitesHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.invitesHint}</p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm font-medium">
          {labels.inviteRole}
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="nb-input mt-1 block text-sm"
          >
            {can.inviteAdmin && <option value="admin">{labels.roleAdmin}</option>}
            <option value="member">{labels.roleMember}</option>
            <option value="viewer">{labels.roleViewer}</option>
          </select>
        </label>
        <button
          type="button"
          onClick={create}
          disabled={busy}
          className="nb-btn bg-blue disabled:opacity-50"
        >
          {busy ? "…" : labels.inviteCreate}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-red">
          {error}
        </p>
      )}

      {/* Le code n'existe qu'ici : seule son empreinte est stockée, il est
          irrécupérable une fois cette carte fermée. */}
      {freshCode && (
        <div className="nb-flat mt-4 space-y-2 p-3">
          <p className="text-sm font-medium">{labels.inviteShownOnce}</p>
          <code className="block break-all font-mono text-xs select-all">{link}</code>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(link ?? "");
              setCopied(true);
            }}
            className="nb-btn px-2 py-1 text-xs"
          >
            {copied ? labels.inviteCopied : labels.inviteCopy}
          </button>
        </div>
      )}

      {invites.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{labels.invitesEmpty}</p>
      ) : (
        <ul className="mt-4 divide-y divide-ink/15">
          {invites.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
              <span className="font-mono text-xs">{invite.codePrefix}…</span>
              {/* Le rôle d'une invitation se lit comme celui d'un membre :
                  afficher la valeur brute mettait « member » en anglais à
                  côté de « Propriétaire ». */}
              <span className="nb-tag text-xs">
                {isTeamRole(invite.role) ? roleLabel(labels, invite.role) : invite.role}
              </span>
              <span className="text-xs text-muted">
                {labels.inviteExpires} {invite.expiresAt}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await revokeTeamInviteAction(invite.id);
                  router.refresh();
                }}
                className="ml-auto text-xs font-medium text-red underline decoration-2"
              >
                {labels.inviteRevoke}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function AuditSection({ audit, labels }: { audit: AuditRow[]; labels: Labels }) {
  return (
    <section className="nb-card p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{labels.auditHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.auditHint}</p>
      </div>
      {audit.length === 0 ? (
        <p className="text-sm text-muted">{labels.auditEmpty}</p>
      ) : (
        <ul className="divide-y divide-ink/15">
          {audit.map((row) => (
            <li key={row.id} className="flex flex-wrap items-baseline gap-2 py-2 text-sm">
              <span className="font-mono text-xs">{row.action}</span>
              {row.target && <span className="text-xs text-muted">{row.target}</span>}
              <span className="ml-auto text-xs text-muted">{row.at}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function RenameSection({ name, labels }: { name: string; labels: Labels }) {
  const router = useRouter();
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="nb-card p-5">
      <h2 className="mb-3 font-semibold">{labels.renameHeading}</h2>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await renameTeamAction(draft);
            router.refresh();
          } catch {
            setError(labels.errorGeneric);
          } finally {
            setBusy(false);
          }
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={60}
          aria-label={labels.renameHeading}
          className="nb-input min-w-0 flex-1"
        />
        <button type="submit" disabled={busy} className="nb-btn disabled:opacity-50">
          {labels.rename}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red">
          {error}
        </p>
      )}
    </section>
  );
}

function LeaveSection({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="nb-card p-5">
      <h2 className="font-semibold">{labels.leaveHeading}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">{labels.leaveHint}</p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!window.confirm(labels.leaveConfirm)) return;
          setBusy(true);
          setError(null);
          try {
            await leaveTeamAction();
            router.refresh();
          } catch (cause) {
            const code = cause instanceof Error ? cause.message : "";
            setError(
              code === "OWNER_CANNOT_LEAVE"
                ? labels.errorOwnerCannotLeave
                : labels.errorGeneric,
            );
            setBusy(false);
          }
        }}
        className="nb-btn bg-pink mt-3 disabled:opacity-50"
      >
        {labels.leave}
      </button>
    </section>
  );
}

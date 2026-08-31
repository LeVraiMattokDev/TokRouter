import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  creditTransactions,
  plans,
  teamAuditLogs,
  teamInvites,
  teamMembers,
  teams,
} from "@/db/schema";
import { isPayingPeriod } from "./billing-period";
// `export … from` réexporte sans introduire les noms ici : ce module les
// utilise aussi, il lui faut donc un import à part entière.
import {
  chooseSpendingAccount,
  isSpendPreference,
  isTeamRole,
  teamCan,
  type InvitableRole,
  type SpendPreference,
  type SpendingAccount,
  type TeamRole,
} from "./team-roles";

// Le vocabulaire des rôles et les capacités vivent dans le module pur
// `team-roles.ts` : ce fichier-ci importe `src/db`, qui ouvre un client
// Postgres au chargement. Un composant `"use client"` qui en tirerait une
// seule valeur embarquerait le driver dans le bundle navigateur et ferait
// échouer le build sur `net`, `tls`, `fs` — c'est arrivé. Réexporté ici pour
// que le code serveur n'ait qu'une adresse à connaître.
export {
  TEAM_ROLES,
  INVITABLE_ROLES,
  SPEND_PREFERENCES,
  isTeamRole,
  isInvitableRole,
  isSpendPreference,
  roleAtLeast,
  teamCan,
  chooseSpendingAccount,
} from './team-roles';
export type {
  TeamRole,
  InvitableRole,
  SpendPreference,
  SpendingAccount,
} from './team-roles';

export type TeamMembership = {
  teamId: string;
  teamName: string;
  role: TeamRole;
  status: string;
  seats: number;
  creditBalance: number;
  monthlyCapCredits: number | null;
  spendFrom: SpendPreference;
  planId: string | null;
  planName: string | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

/**
 * L'équipe d'une personne, ou `null`. Une personne n'appartient qu'à une
 * seule équipe (contrainte unique en base), ce qui rend « quelle cagnotte
 * débiter ? » déterministe.
 */
export async function getTeamMembership(userId: string): Promise<TeamMembership | null> {
  const [row] = await db
    .select({
      teamId: teams.id,
      teamName: teams.name,
      role: teamMembers.role,
      status: teams.status,
      seats: teams.seats,
      creditBalance: teams.creditBalance,
      monthlyCapCredits: teamMembers.monthlyCapCredits,
      spendFrom: teamMembers.spendFrom,
      planId: teams.planId,
      planName: plans.name,
      currentPeriodEnd: teams.currentPeriodEnd,
      cancelAtPeriodEnd: teams.cancelAtPeriodEnd,
    })
    .from(teamMembers)
    .innerJoin(teams, eq(teamMembers.teamId, teams.id))
    .leftJoin(plans, eq(teams.planId, plans.id))
    .where(eq(teamMembers.userId, userId))
    .limit(1);

  if (!row) return null;
  return {
    ...row,
    role: isTeamRole(row.role) ? row.role : "viewer",
    creditBalance: Number(row.creditBalance),
    monthlyCapCredits: row.monthlyCapCredits === null ? null : Number(row.monthlyCapCredits),
    spendFrom: row.spendFrom === "personal" ? "personal" : "team",
  };
}

/**
 * Une équipe paie-t-elle réellement ? La règle vit dans `billing-period.ts`,
 * partagée avec l'émission des droits PinLLM : deux copies d'une règle de
 * facturation finissent par diverger, et ce jour-là quelqu'un garde des
 * droits qu'il ne paie plus.
 */
export function isTeamActive(
  team: { status: string; currentPeriodEnd: Date | null },
  at?: number,
): boolean {
  return isPayingPeriod(team.status, team.currentPeriodEnd, at);
}

function startOfMonth(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

/** Consommation d'un membre sur la cagnotte de l'équipe, mois calendaire en cours. */
export async function monthlySpendForMember(teamId: string, userId: string): Promise<number> {
  const [row] = await db
    .select({ spent: sql<string>`coalesce(sum(-${creditTransactions.amount}), 0)` })
    .from(creditTransactions)
    .where(
      and(
        eq(creditTransactions.teamId, teamId),
        eq(creditTransactions.userId, userId),
        eq(creditTransactions.type, "usage"),
        gte(creditTransactions.createdAt, startOfMonth()),
      ),
    );
  return Number(row?.spent ?? 0);
}

export type TeamSpendDecision =
  | { allowed: true; teamId: string }
  | { allowed: false; reason: "team_inactive" | "no_balance" | "cap_reached" | "role_cannot_spend" };

/**
 * La personne peut-elle faire passer une requête sur la cagnotte de son
 * équipe ? Renvoie une raison plutôt qu'un booléen : l'appelant doit pouvoir
 * expliquer le refus, « accès refusé » sans motif est ingérable côté support.
 */
export async function canSpendFromTeam(userId: string): Promise<TeamSpendDecision | null> {
  const membership = await getTeamMembership(userId);
  if (!membership) return null;

  if (!teamCan.spend(membership.role)) {
    return { allowed: false, reason: "role_cannot_spend" };
  }
  if (!isTeamActive(membership)) return { allowed: false, reason: "team_inactive" };
  if (membership.creditBalance <= 0) return { allowed: false, reason: "no_balance" };

  if (membership.monthlyCapCredits !== null) {
    const spent = await monthlySpendForMember(membership.teamId, userId);
    if (spent >= membership.monthlyCapCredits) {
      return { allowed: false, reason: "cap_reached" };
    }
  }
  return { allowed: true, teamId: membership.teamId };
}

/**
 * Qui paie cette requête ?
 *
 * Une requête ne peut pas être débitée deux fois : il faut donc **un seul**
 * payeur, désigné avant l'appel et réutilisé au moment du débit. Résoudre à
 * nouveau après la réponse exposerait à changer d'avis en cours de route (un
 * plafond franchi entre-temps, par exemple) et à débiter une autre cagnotte
 * que celle qui a autorisé la requête.
 *
 * Le membre choisit son fonds principal (`teamMembers.spendFrom`), l'équipe
 * par défaut : c'est le sens d'une offre d'équipe, le travail fait dans
 * l'organisation est à sa charge. L'autre fonds reste un **repli** quand le
 * premier ne peut pas payer — équipe impayée, cagnotte à sec, plafond atteint,
 * ou solde personnel vide. Le réglage désigne donc qui paie d'habitude, il ne
 * bloque jamais quelqu'un qui a de quoi payer autrement.
 */
export async function resolveSpendingAccount(
  userId: string,
  personalIsPaying: boolean,
): Promise<SpendingAccount> {
  const membership = await getTeamMembership(userId);

  // Hors équipe, rien à arbitrer — inutile d'interroger la cagnotte.
  if (!membership) {
    return chooseSpendingAccount({ membership: null, teamCanPay: false, personalIsPaying });
  }

  const teamDecision = await canSpendFromTeam(userId);
  return chooseSpendingAccount({
    membership: {
      teamId: membership.teamId,
      spendFrom: isSpendPreference(membership.spendFrom) ? membership.spendFrom : "team",
    },
    teamCanPay: teamDecision?.allowed === true,
    personalIsPaying,
  });
}

/**
 * La personne a-t-elle de quoi payer ses requêtes — par elle-même ou par son
 * équipe ?
 *
 * C'est la seule question que doivent poser les gardes de la version gratuite.
 * Regarder le seul abonnement personnel plafonnerait à cinq messages par jour
 * un membre dont l'équipe paie, ce qui viderait l'offre d'équipe de son sens.
 */
export async function hasFunding(
  userId: string,
  personalIsPaying: boolean,
): Promise<boolean> {
  if (personalIsPaying) return true;
  const account = await resolveSpendingAccount(userId, personalIsPaying);
  return account.kind !== "free";
}

/**
 * Débite la cagnotte commune en gardant trace de qui a consommé.
 *
 * Comme `debitCredits`, le solde peut passer légèrement en négatif : le débit
 * a lieu après la réponse du fournisseur, et refuser d'écrire une consommation
 * déjà survenue reviendrait à l'offrir.
 */
export async function debitTeamCredits(opts: {
  teamId: string;
  userId: string;
  amount: number;
  description?: string;
}) {
  const { teamId, userId, amount, description } = opts;
  if (amount <= 0) return;
  await db.transaction(async (tx) => {
    await tx.insert(creditTransactions).values({
      teamId,
      userId,
      amount: (-amount).toFixed(8),
      type: "usage",
      description,
    });
    await tx
      .update(teams)
      .set({
        creditBalance: sql`${teams.creditBalance} - ${amount.toFixed(8)}`,
        updatedAt: new Date(),
      })
      .where(eq(teams.id, teamId));
  });
}

/** Crédite la cagnotte. `ref` rend l'opération idempotente (webhooks Stripe). */
export async function grantTeamCredits(opts: {
  teamId: string;
  actorId: string;
  amount: number;
  type?: "grant" | "adjustment";
  description?: string;
  ref?: string;
}) {
  const { teamId, actorId, amount, type = "grant", description, ref } = opts;
  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(creditTransactions)
      .values({ teamId, userId: actorId, amount: amount.toFixed(8), type, description, ref })
      .onConflictDoNothing({ target: creditTransactions.ref })
      .returning({ id: creditTransactions.id });
    if (inserted.length === 0) return; // `ref` déjà traité
    await tx
      .update(teams)
      .set({
        creditBalance: sql`${teams.creditBalance} + ${amount.toFixed(8)}`,
        updatedAt: new Date(),
      })
      .where(eq(teams.id, teamId));
  });
}

/**
 * Recale `teams.seats` sur le nombre réel de membres et renvoie la valeur.
 * La table des membres fait foi ; `seats` n'en est qu'un miroir, envoyé à
 * Stripe comme quantité.
 */
export async function syncTeamSeats(teamId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(teamMembers)
    .where(eq(teamMembers.teamId, teamId));
  const seats = Math.max(1, row?.count ?? 1);
  await db.update(teams).set({ seats, updatedAt: new Date() }).where(eq(teams.id, teamId));
  return seats;
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

const INVITE_PREFIX = "tinv_";
export const INVITE_TTL_DAYS = 14;

export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/**
 * Crée une invitation à usage unique. Le code n'est retourné qu'ici : seul
 * son empreinte est stockée, donc il est impossible de le retrouver ensuite —
 * perdu, il faut en générer un autre.
 */
export async function createTeamInvite(opts: {
  teamId: string;
  role: InvitableRole;
  createdBy: string;
}): Promise<{ code: string }> {
  const code = INVITE_PREFIX + randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 3600 * 1000);
  await db.insert(teamInvites).values({
    teamId: opts.teamId,
    codeHash: hashInviteCode(code),
    codePrefix: code.slice(0, INVITE_PREFIX.length + 6),
    role: opts.role,
    createdBy: opts.createdBy,
    expiresAt,
  });
  return { code };
}

export type InviteRedemption =
  | { ok: true; teamId: string; teamName: string; role: TeamRole }
  | {
      ok: false;
      reason: "unknown" | "used" | "revoked" | "expired" | "already_in_a_team" | "team_full";
    };

/**
 * Consomme une invitation. Tout se joue dans une transaction et le marquage
 * « utilisée » est conditionné à `used_at IS NULL` : deux personnes qui
 * cliquent le même lien au même instant ne peuvent pas entrer toutes les deux.
 */
export async function redeemTeamInvite(code: string, userId: string): Promise<InviteRedemption> {
  const codeHash = hashInviteCode(code.trim());

  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(teamInvites)
      .where(eq(teamInvites.codeHash, codeHash))
      .limit(1);

    if (!invite) return { ok: false, reason: "unknown" } as const;
    if (invite.revokedAt) return { ok: false, reason: "revoked" } as const;
    if (invite.usedAt) return { ok: false, reason: "used" } as const;
    if (invite.expiresAt <= new Date()) return { ok: false, reason: "expired" } as const;

    const [existing] = await tx
      .select({ id: teamMembers.id })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId))
      .limit(1);
    if (existing) return { ok: false, reason: "already_in_a_team" } as const;

    const [team] = await tx.select().from(teams).where(eq(teams.id, invite.teamId)).limit(1);
    if (!team) return { ok: false, reason: "unknown" } as const;

    // Marquage conditionnel : si une autre transaction a consommé
    // l'invitation entre-temps, aucune ligne n'est touchée et on abandonne.
    const claimed = await tx
      .update(teamInvites)
      .set({ usedAt: new Date(), usedBy: userId })
      .where(and(eq(teamInvites.id, invite.id), isNull(teamInvites.usedAt)))
      .returning({ id: teamInvites.id });
    if (claimed.length === 0) return { ok: false, reason: "used" } as const;

    const role: TeamRole = isTeamRole(invite.role) ? invite.role : "member";
    await tx.insert(teamMembers).values({ teamId: invite.teamId, userId, role });

    const [count] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(teamMembers)
      .where(eq(teamMembers.teamId, invite.teamId));
    await tx
      .update(teams)
      .set({ seats: Math.max(1, count?.n ?? 1), updatedAt: new Date() })
      .where(eq(teams.id, invite.teamId));

    return { ok: true, teamId: team.id, teamName: team.name, role } as const;
  });
}

// ---------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------

export async function recordTeamAudit(opts: {
  teamId: string;
  actorId: string | null;
  action: string;
  target?: string | null;
}) {
  await db.insert(teamAuditLogs).values({
    teamId: opts.teamId,
    actorId: opts.actorId,
    action: opts.action,
    target: opts.target ?? null,
  });
}

export async function listTeamAudit(teamId: string, limit = 100) {
  return db
    .select()
    .from(teamAuditLogs)
    .where(eq(teamAuditLogs.teamId, teamId))
    .orderBy(desc(teamAuditLogs.createdAt))
    .limit(limit);
}

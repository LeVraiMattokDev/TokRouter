"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { teamMembers, teams, teamInvites } from "@/db/schema";
import { isDevMode } from "./dev-mode";
import { getSession, isAdmin, requireUser } from "./session";
import { getStripe } from "./stripe";
import { plans } from "@/db/schema";
import { syncTeamSubscriptionQuantity } from "@/lib/team-billing";
import {
  createTeamInvite,
  getTeamMembership,
  grantTeamCredits,
  isInvitableRole,
  isTeamRole,
  recordTeamAudit,
  redeemTeamInvite,
  teamCan,
  type InvitableRole,
  type TeamRole,
} from "./teams";

/**
 * Toute action d'équipe repasse par ici. Masquer un bouton n'est pas une
 * autorisation : l'appartenance et le rôle sont relus en base à chaque appel,
 * jamais reçus du client. L'identifiant d'équipe n'est d'ailleurs pas un
 * paramètre — il est déduit de la session, ce qui rend impossible d'agir sur
 * l'équipe de quelqu'un d'autre en changeant un champ caché.
 */
async function requireTeamRole(minimumCheck: (role: TeamRole) => boolean) {
  const user = await requireUser();
  const membership = await getTeamMembership(user.id);
  if (!membership) throw new Error("NO_TEAM");
  if (!minimumCheck(membership.role)) throw new Error("FORBIDDEN");
  return { user, membership };
}

function revalidateTeamViews() {
  revalidatePath("/teams/manage");
  revalidatePath("/settings");
}

// ---------------------------------------------------------------------------
// Cycle de vie de l'équipe
// ---------------------------------------------------------------------------

export async function createTeamAction(name: string) {
  const user = await requireUser();
  const trimmed = name.trim().slice(0, 60);
  if (!trimmed) throw new Error("NAME_REQUIRED");

  // Une personne n'appartient qu'à une seule équipe. La contrainte unique en
  // base est la vraie garantie ; ce contrôle sert à renvoyer une erreur
  // lisible plutôt qu'une violation de contrainte brute.
  const existing = await getTeamMembership(user.id);
  if (existing) throw new Error("ALREADY_IN_A_TEAM");

  const teamId = await db.transaction(async (tx) => {
    const [team] = await tx
      .insert(teams)
      .values({ name: trimmed, ownerId: user.id, seats: 1 })
      .returning({ id: teams.id });
    await tx.insert(teamMembers).values({
      teamId: team.id,
      userId: user.id,
      role: "owner",
    });
    return team.id;
  });

  await recordTeamAudit({
    teamId,
    actorId: user.id,
    action: "team.created",
    target: trimmed,
  });
  revalidateTeamViews();
  return { teamId };
}

export async function renameTeamAction(name: string) {
  const { user, membership } = await requireTeamRole(teamCan.manageTeam);
  const trimmed = name.trim().slice(0, 60);
  if (!trimmed) throw new Error("NAME_REQUIRED");

  await db
    .update(teams)
    .set({ name: trimmed, updatedAt: new Date() })
    .where(eq(teams.id, membership.teamId));
  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "team.renamed",
    target: trimmed,
  });
  revalidateTeamViews();
}

/**
 * Quitter une équipe. Le propriétaire ne le peut pas : l'équipe porte
 * l'abonnement et la cagnotte, la laisser sans propriétaire créerait une
 * facturation sans responsable. Il doit d'abord transférer la propriété.
 */
export async function leaveTeamAction() {
  const user = await requireUser();
  const membership = await getTeamMembership(user.id);
  if (!membership) throw new Error("NO_TEAM");
  if (membership.role === "owner") throw new Error("OWNER_CANNOT_LEAVE");

  await db
    .delete(teamMembers)
    .where(
      and(eq(teamMembers.teamId, membership.teamId), eq(teamMembers.userId, user.id)),
    );
  await syncTeamSubscriptionQuantity(membership.teamId);
  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "member.left",
    target: user.email,
  });
  revalidateTeamViews();
}

/**
 * Transfert de propriété. Le nouveau propriétaire doit déjà être membre, et
 * l'ancien redevient `admin` — jamais rien, sinon un transfert accidentel
 * l'exclurait de sa propre équipe.
 */
export async function transferOwnershipAction(targetUserId: string) {
  const { user, membership } = await requireTeamRole(teamCan.manageTeam);
  if (targetUserId === user.id) throw new Error("ALREADY_OWNER");

  const [target] = await db
    .select({ id: teamMembers.id })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    )
    .limit(1);
  if (!target) throw new Error("NOT_A_MEMBER");

  await db.transaction(async (tx) => {
    await tx
      .update(teamMembers)
      .set({ role: "owner" })
      .where(
        and(
          eq(teamMembers.teamId, membership.teamId),
          eq(teamMembers.userId, targetUserId),
        ),
      );
    await tx
      .update(teamMembers)
      .set({ role: "admin" })
      .where(
        and(eq(teamMembers.teamId, membership.teamId), eq(teamMembers.userId, user.id)),
      );
    await tx
      .update(teams)
      .set({ ownerId: targetUserId, updatedAt: new Date() })
      .where(eq(teams.id, membership.teamId));
  });

  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "team.ownership_transferred",
    target: targetUserId,
  });
  revalidateTeamViews();
}

// ---------------------------------------------------------------------------
// Membres
// ---------------------------------------------------------------------------

export async function setMemberRoleAction(targetUserId: string, role: string) {
  const { user, membership } = await requireTeamRole(teamCan.manageMembers);
  if (!isTeamRole(role) || role === "owner") throw new Error("INVALID_ROLE");
  if (targetUserId === user.id) throw new Error("CANNOT_CHANGE_OWN_ROLE");

  const [target] = await db
    .select({ role: teamMembers.role })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    )
    .limit(1);
  if (!target) throw new Error("NOT_A_MEMBER");
  // Seul le propriétaire peut rétrograder un admin : sans cela, deux admins
  // pourraient se destituer mutuellement.
  if (target.role === "owner") throw new Error("CANNOT_DEMOTE_OWNER");
  if (target.role === "admin" && membership.role !== "owner") {
    throw new Error("FORBIDDEN");
  }

  await db
    .update(teamMembers)
    .set({ role })
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    );
  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "member.role_changed",
    target: `${targetUserId} → ${role}`,
  });
  revalidateTeamViews();
}

export async function removeMemberAction(targetUserId: string) {
  const { user, membership } = await requireTeamRole(teamCan.manageMembers);
  if (targetUserId === user.id) throw new Error("CANNOT_REMOVE_SELF");

  const [target] = await db
    .select({ role: teamMembers.role })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    )
    .limit(1);
  if (!target) throw new Error("NOT_A_MEMBER");
  if (target.role === "owner") throw new Error("CANNOT_REMOVE_OWNER");
  if (target.role === "admin" && membership.role !== "owner") {
    throw new Error("FORBIDDEN");
  }

  await db
    .delete(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    );
  await syncTeamSubscriptionQuantity(membership.teamId);
  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "member.removed",
    target: targetUserId,
  });
  revalidateTeamViews();
}

/** `null` retire le plafond ; la valeur est en crédits. */
export async function setMemberCapAction(targetUserId: string, cap: number | null) {
  const { user, membership } = await requireTeamRole(teamCan.manageMembers);
  if (cap !== null && (!Number.isFinite(cap) || cap < 0)) throw new Error("INVALID_CAP");

  const [target] = await db
    .select({ id: teamMembers.id })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    )
    .limit(1);
  if (!target) throw new Error("NOT_A_MEMBER");

  await db
    .update(teamMembers)
    .set({ monthlyCapCredits: cap === null ? null : cap.toFixed(8) })
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    );
  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: cap === null ? "member.cap_cleared" : "member.cap_set",
    target: cap === null ? targetUserId : `${targetUserId} → ${cap}`,
  });
  revalidateTeamViews();
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

/**
 * Le code retourné n'est lisible qu'ici : seule son empreinte est stockée.
 * L'appelant doit l'afficher immédiatement, il sera irrécupérable ensuite.
 */
export async function createTeamInviteAction(role: string) {
  const { user, membership } = await requireTeamRole(teamCan.manageMembers);
  if (!isInvitableRole(role)) throw new Error("INVALID_ROLE");
  // Seul le propriétaire peut recruter un admin.
  if (role === "admin" && membership.role !== "owner") throw new Error("FORBIDDEN");

  const { code } = await createTeamInvite({
    teamId: membership.teamId,
    role: role as InvitableRole,
    createdBy: user.id,
  });
  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "invite.created",
    target: role,
  });
  revalidateTeamViews();
  return { code };
}

export async function revokeTeamInviteAction(inviteId: string) {
  const { user, membership } = await requireTeamRole(teamCan.manageMembers);
  await db
    .update(teamInvites)
    .set({ revokedAt: new Date() })
    .where(
      and(eq(teamInvites.id, inviteId), eq(teamInvites.teamId, membership.teamId)),
    );
  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "invite.revoked",
    target: inviteId,
  });
  revalidateTeamViews();
}

/**
 * Rejoint une équipe. Renvoie le motif d'échec plutôt qu'une exception : les
 * six cas appellent six messages différents à l'écran, « invitation
 * invalide » pour tous serait inexploitable pour la personne comme pour le
 * support.
 */
export async function joinTeamAction(code: string) {
  const user = await requireUser();
  const trimmed = code.trim();
  if (!trimmed) return { ok: false as const, reason: "unknown" as const };

  const result = await redeemTeamInvite(trimmed, user.id);
  if (result.ok) {
    // Le siège supplémentaire est facturé au prorata. La fonction absorbe
    // ses propres erreurs : un incident Stripe ne doit pas empêcher
    // quelqu'un de rejoindre une équipe où il vient d'être invité.
    await syncTeamSubscriptionQuantity(result.teamId);
    await recordTeamAudit({
      teamId: result.teamId,
      actorId: user.id,
      action: "member.joined",
      target: user.email,
    });
    revalidateTeamViews();
  }
  return result;
}

// ---------------------------------------------------------------------------
// Admin (panneau d'administration du site)
// ---------------------------------------------------------------------------

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("FORBIDDEN");
}

/** Ajuste la cagnotte d'une équipe à la main. Tracé dans le ledger. */
export async function adminAdjustTeamCreditsAction(input: {
  teamId: string;
  amount: number;
  description?: string;
}) {
  await requireAdmin();
  const admin = await getSession();
  if (!Number.isFinite(input.amount) || input.amount === 0) {
    throw new Error("INVALID_AMOUNT");
  }

  const [team] = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(eq(teams.id, input.teamId))
    .limit(1);
  if (!team) throw new Error("TEAM_NOT_FOUND");

  await grantTeamCredits({
    teamId: team.id,
    actorId: admin!.user.id,
    amount: input.amount,
    type: "adjustment",
    description: input.description?.trim() || "Ajustement administrateur",
  });
  await recordTeamAudit({
    teamId: team.id,
    actorId: admin!.user.id,
    action: "admin.credits_adjusted",
    target: String(input.amount),
  });
  revalidatePath("/admin/teams");
  revalidateTeamViews();
}

/**
 * Active ou suspend une équipe à la main. Sert tant que la facturation par
 * siège n'est pas branchée, et reste utile ensuite pour un geste commercial
 * ou une suspension pour impayé.
 */
export async function adminSetTeamStatusAction(teamId: string, status: string) {
  await requireAdmin();
  const admin = await getSession();
  const allowed = ["active", "trialing", "past_due", "canceled", "inactive"];
  if (!allowed.includes(status)) throw new Error("INVALID_STATUS");

  await db
    .update(teams)
    .set({ status, updatedAt: new Date() })
    .where(eq(teams.id, teamId));
  await recordTeamAudit({
    teamId,
    actorId: admin!.user.id,
    action: "admin.status_changed",
    target: status,
  });
  revalidatePath("/admin/teams");
  revalidateTeamViews();
}

/** Rattache une équipe à une offre `kind = 'team'`. */
export async function adminSetTeamPlanAction(teamId: string, planId: string | null) {
  await requireAdmin();
  const admin = await getSession();
  await db
    .update(teams)
    .set({ planId, updatedAt: new Date() })
    .where(eq(teams.id, teamId));
  await recordTeamAudit({
    teamId,
    actorId: admin!.user.id,
    action: "admin.plan_changed",
    target: planId ?? "aucune",
  });
  revalidatePath("/admin/teams");
  revalidateTeamViews();
}

/**
 * Crée une offre d'équipe. Distincte de `createPlanAction` : pour une offre
 * d'équipe, le prix et les crédits s'entendent **par siège**, et la quantité
 * Stripe suivra le nombre de membres. Le produit Stripe le dit dans son nom,
 * pour qu'une facture reste lisible des mois plus tard.
 */
export async function createTeamPlanAction(input: {
  name: string;
  description?: string;
  pricePerSeatEuros: number;
  creditsPerSeatPerMonth: number;
}) {
  await requireAdmin();
  const name = input.name.trim();
  if (!name || input.pricePerSeatEuros <= 0 || input.creditsPerSeatPerMonth <= 0) {
    throw new Error("INVALID_PLAN");
  }

  let stripeProductId = `dev_team_product_${Date.now()}`;
  let stripePriceId = `dev_team_price_${Date.now()}`;
  if (!isDevMode()) {
    const product = await getStripe().products.create({
      name: `TokRouter Équipe — ${name}`,
      description: input.description?.trim() || undefined,
    });
    const price = await getStripe().prices.create({
      product: product.id,
      unit_amount: Math.round(input.pricePerSeatEuros * 100),
      currency: "eur",
      recurring: { interval: "month" },
    });
    stripeProductId = product.id;
    stripePriceId = price.id;
  }

  await db.insert(plans).values({
    name,
    description: input.description?.trim() || null,
    priceCents: Math.round(input.pricePerSeatEuros * 100),
    creditsPerMonth: input.creditsPerSeatPerMonth.toFixed(8),
    stripeProductId,
    stripePriceId,
    kind: "team",
  });
  revalidatePath("/admin/plans");
  revalidatePath("/admin/teams");
  revalidatePath("/pricing");
}

/** Bascule une offre existante entre personnelle et équipe. */
export async function setPlanKindAction(planId: string, kind: string) {
  await requireAdmin();
  if (kind !== "individual" && kind !== "team") throw new Error("INVALID_KIND");
  await db.update(plans).set({ kind }).where(eq(plans.id, planId));
  revalidatePath("/admin/plans");
  revalidatePath("/admin/teams");
  revalidatePath("/pricing");
}


/**
 * Souscrire une offre d'équipe. Réservé au propriétaire : c'est lui qui est
 * facturé, et `teamCan.manageBilling` le dit déjà.
 *
 * Renvoie l'URL de paiement Stripe, ou `null` en mode développement où
 * l'équipe est activée directement — sans quoi la fonctionnalité serait
 * inessayable sans compte Stripe.
 */
export async function startTeamSubscriptionAction(planId: string) {
  const { user, membership } = await requireTeamRole(teamCan.manageBilling);

  const { startTeamCheckout } = await import("./team-billing");
  const { url } = await startTeamCheckout({
    teamId: membership.teamId,
    planId,
    actorId: user.id,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  });

  await recordTeamAudit({
    teamId: membership.teamId,
    actorId: user.id,
    action: "team.subscription_started",
    target: planId,
  });
  revalidateTeamViews();
  return { url };
}

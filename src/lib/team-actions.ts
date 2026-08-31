"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { teamApplications, teamMembers, teams, teamInvites } from "@/db/schema";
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
  isSpendPreference,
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

/**
 * Postuler pour ouvrir une équipe.
 *
 * Une équipe ne se crée plus en libre service : elle porte un abonnement
 * facturé au siège et une cagnotte partagée, et son ouverture est une
 * décision commerciale. L'entreprise candidate, un administrateur tranche.
 */
export async function applyForTeamAction(input: {
  companyName: string;
  companySize?: string;
  requestedSeats?: number | string;
  contactName?: string;
  website?: string;
  useCase: string;
}) {
  const user = await requireUser();
  const companyName = input.companyName.trim().slice(0, 80);
  const useCase = input.useCase.trim().slice(0, 1000);
  if (!companyName) throw new Error("COMPANY_REQUIRED");
  if (useCase.length < 20) throw new Error("USE_CASE_TOO_SHORT");

  // Le nombre de sièges conditionne la facturation à l'ouverture : une valeur
  // absurde se corrige ici plutôt que de remonter jusqu'à Stripe.
  const seatsRaw = Number(input.requestedSeats);
  const requestedSeats =
    Number.isFinite(seatsRaw) && seatsRaw >= 1 ? Math.min(Math.round(seatsRaw), 500) : null;

  const existing = await getTeamMembership(user.id);
  if (existing) throw new Error("ALREADY_IN_A_TEAM");

  const [pending] = await db
    .select({ id: teamApplications.id })
    .from(teamApplications)
    .where(
      and(
        eq(teamApplications.userId, user.id),
        eq(teamApplications.status, "pending"),
      ),
    )
    .limit(1);
  if (pending) throw new Error("APPLICATION_PENDING");

  await db.insert(teamApplications).values({
    userId: user.id,
    companyName,
    companySize: input.companySize?.trim().slice(0, 40) || null,
    requestedSeats,
    contactName: input.contactName?.trim().slice(0, 80) || null,
    website: input.website?.trim().slice(0, 200) || null,
    useCase,
  });
  revalidateTeamViews();
}

/**
 * Décision de l'administrateur.
 *
 * Une acceptation **ouvre l'équipe séance tenante**, avec le candidat pour
 * propriétaire : laisser un état « accepté mais pas encore créé » obligerait
 * la personne à revenir cliquer, et laisserait une candidature acceptée sans
 * équipe si elle ne le faisait jamais.
 */
export async function reviewTeamApplicationAction(
  applicationId: string,
  decision: "approved" | "rejected",
  note?: string,
  /**
   * Offre rattachée à l'acceptation. Choisie ici, la facturation est en place
   * dès l'ouverture : le propriétaire n'a plus qu'à payer. Sans elle, l'équipe
   * existe mais reste `inactive` et ne peut rien consommer — état légitime si
   * l'offre se décide plus tard, mais qu'il vaut mieux ne pas subir par défaut.
   */
  planId?: string | null,
) {
  await requireAdmin();
  const reviewer = await requireUser();

  const [application] = await db
    .select()
    .from(teamApplications)
    .where(eq(teamApplications.id, applicationId))
    .limit(1);
  if (!application) throw new Error("NOT_FOUND");
  if (application.status !== "pending") throw new Error("ALREADY_REVIEWED");

  if (decision === "rejected") {
    await db
      .update(teamApplications)
      .set({
        status: "rejected",
        reviewedBy: reviewer.id,
        reviewedAt: new Date(),
        reviewNote: note?.trim().slice(0, 500) || null,
      })
      .where(eq(teamApplications.id, applicationId));
    revalidatePath("/admin/teams");
    revalidateTeamViews();
    return;
  }

  // Le candidat a pu rejoindre une autre équipe entre-temps : la contrainte
  // « une seule équipe par personne » l'emporte sur la décision.
  const alreadyMember = await getTeamMembership(application.userId);
  if (alreadyMember) throw new Error("APPLICANT_ALREADY_IN_A_TEAM");

  const teamId = await db.transaction(async (tx) => {
    const [team] = await tx
      .insert(teams)
      .values({
        name: application.companyName,
        ownerId: application.userId,
        // Un seul membre à l'ouverture : le propriétaire. Les sièges demandés
        // servent à choisir l'offre, pas à facturer des places vides — la
        // quantité suivra les arrivées réelles (`syncTeamSubscriptionQuantity`).
        seats: 1,
        planId: planId || null,
      })
      .returning({ id: teams.id });
    await tx.insert(teamMembers).values({
      teamId: team.id,
      userId: application.userId,
      role: "owner",
    });
    await tx
      .update(teamApplications)
      .set({
        status: "approved",
        reviewedBy: reviewer.id,
        reviewedAt: new Date(),
        reviewNote: note?.trim().slice(0, 500) || null,
        teamId: team.id,
      })
      .where(eq(teamApplications.id, applicationId));
    return team.id;
  });

  await recordTeamAudit({
    teamId,
    actorId: reviewer.id,
    action: "team.created_from_application",
    target: planId
      ? `${application.companyName} → ${planId}`
      : application.companyName,
  });
  revalidatePath("/admin/teams");
  revalidateTeamViews();
  return { teamId };
}

/**
 * Candidature en cours ou décidée de la personne connectée, s'il y en a une.
 *
 * L'identifiant vient de la session, jamais d'un argument. Ce module porte
 * `"use server"` : chacune de ses fonctions exportées est une route POST
 * publique, appelable directement sans passer par la page qui l'utilise. Avec
 * un `userId` en paramètre — ce qu'était la signature précédente — n'importe
 * qui pouvait lire la candidature de n'importe quel compte (motivation,
 * statut, décision) en fournissant son identifiant. Les deux appelants
 * passaient déjà l'utilisateur de la session : la lire ici ne change rien pour
 * eux et ferme l'accès direct.
 */
export async function getMyTeamApplication() {
  const user = await requireUser();
  const [row] = await db
    .select()
    .from(teamApplications)
    .where(eq(teamApplications.userId, user.id))
    .orderBy(desc(teamApplications.createdAt))
    .limit(1);
  return row ?? null;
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
/**
 * Le plafond mensuel est un contrôle budgétaire, pas un réglage de confort :
 * il décide combien de la cagnotte commune un membre peut dépenser. Il porte
 * donc les mêmes garde-fous que `setMemberRoleAction`, qui manquaient ici.
 *
 * Sans le garde sur soi-même, un admin pouvait tout simplement effacer le
 * plafond que le propriétaire venait de lui poser, et vider la cagnotte —
 * la restriction ne tenait qu'à ce qu'il n'y pense pas. Sans les gardes sur la
 * cible, il pouvait aussi plafonner le propriétaire (qui paie l'abonnement) ou
 * un autre admin, ce qui transforme un outil de budget en moyen de blocage
 * entre pairs.
 */
export async function setMemberCapAction(targetUserId: string, cap: number | null) {
  const { user, membership } = await requireTeamRole(teamCan.manageMembers);
  if (cap !== null && (!Number.isFinite(cap) || cap < 0)) throw new Error("INVALID_CAP");
  if (targetUserId === user.id) throw new Error("CANNOT_CHANGE_OWN_CAP");

  const [target] = await db
    .select({ id: teamMembers.id, role: teamMembers.role })
    .from(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, targetUserId),
      ),
    )
    .limit(1);
  if (!target) throw new Error("NOT_A_MEMBER");
  // Le propriétaire porte la facture : personne ne lui coupe l'accès au fonds.
  if (target.role === "owner") throw new Error("CANNOT_CAP_OWNER");
  // Entre admins, seul le propriétaire tranche — même règle que pour les rôles.
  if (target.role === "admin" && membership.role !== "owner") {
    throw new Error("FORBIDDEN");
  }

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

/**
 * Envoie un e-mail de test à l'administrateur connecté.
 *
 * Le vrai test de SMTP n'est pas la connexion mais la remise : un serveur
 * peut accepter la connexion et refuser l'expéditeur, ou faire disparaître le
 * message. Envoyer réellement est le seul moyen de le savoir.
 */
export async function sendTestEmailAction() {
  await requireAdmin();
  const user = await requireUser();
  const { sendEmail } = await import("./mailer");
  const now = new Date().toISOString();
  await sendEmail({
    to: user.email,
    subject: "Test SMTP TokRouter",
    text: `Cet e-mail confirme que l'envoi SMTP fonctionne.\n\nÉmis le ${now}.`,
    html: `<p>Cet e-mail confirme que l'envoi SMTP fonctionne.</p><p>Émis le ${now}.</p>`,
  });
}

/**
 * Choisir son fonds principal : la cagnotte de l'équipe ou son solde
 * personnel. Chacun règle le sien — ce n'est pas une décision d'équipe, et le
 * réglage ne donne accès à rien de plus que ce que le rôle autorise déjà.
 */
export async function setSpendFromAction(preference: string) {
  const user = await requireUser();
  const membership = await getTeamMembership(user.id);
  if (!membership) throw new Error("NO_TEAM");
  if (!isSpendPreference(preference)) throw new Error("INVALID_PREFERENCE");

  await db
    .update(teamMembers)
    .set({ spendFrom: preference })
    .where(
      and(
        eq(teamMembers.teamId, membership.teamId),
        eq(teamMembers.userId, user.id),
      ),
    );
  revalidateTeamViews();
}

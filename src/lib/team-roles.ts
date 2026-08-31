/**
 * Vocabulaire des rôles d'équipe et règles d'autorisation qui en découlent.
 *
 * Module volontairement **pur** : aucun accès base, aucun import. `src/lib/teams.ts`
 * importe `src/db`, qui ouvre un client Postgres au chargement — importer une
 * seule de ses valeurs depuis un composant `"use client"` embarquerait le
 * driver dans le bundle navigateur et ferait échouer le build sur `net`,
 * `tls`, `fs`. Les composants importent donc ce fichier-ci ; `teams.ts` le
 * réexporte pour que le code serveur n'ait qu'une adresse à connaître.
 */

/** Du plus large au plus restreint : l'ordre porte la hiérarchie. */
export const TEAM_ROLES = ["owner", "admin", "member", "viewer"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

/** Rôles qu'une invitation peut accorder : on ne s'invite pas propriétaire. */
export const INVITABLE_ROLES = ["admin", "member", "viewer"] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export function isTeamRole(value: string): value is TeamRole {
  return (TEAM_ROLES as readonly string[]).includes(value);
}

export function isInvitableRole(value: string): value is InvitableRole {
  return (INVITABLE_ROLES as readonly string[]).includes(value);
}

const RANK: Record<TeamRole, number> = { owner: 0, admin: 1, member: 2, viewer: 3 };

/** `true` si `role` est au moins aussi large que `minimum`. */
export function roleAtLeast(role: TeamRole, minimum: TeamRole): boolean {
  return RANK[role] <= RANK[minimum];
}

/**
 * Capacités dérivées du rôle. Centralisées ici plutôt que retestées à la main
 * dans chaque écran : une règle d'autorisation dispersée finit toujours par
 * diverger d'un endroit à l'autre.
 *
 * Côté interface elles servent à masquer ce qui est interdit ; côté serveur
 * elles font autorité. Masquer un bouton n'a jamais été une autorisation.
 */
export const teamCan = {
  /** Inviter, retirer un membre, changer un rôle, fixer un plafond. */
  manageMembers: (role: TeamRole) => roleAtLeast(role, "admin"),
  /** Changer d'offre, résilier, accéder au portail de facturation. */
  manageBilling: (role: TeamRole) => role === "owner",
  /** Renommer l'équipe, la supprimer. */
  manageTeam: (role: TeamRole) => role === "owner",
  /** Lire le journal d'audit et la consommation détaillée. */
  viewAudit: (role: TeamRole) => roleAtLeast(role, "admin"),
  /** Consommer la cagnotte. Un `viewer` observe, il ne dépense pas. */
  spend: (role: TeamRole) => roleAtLeast(role, "member"),
};

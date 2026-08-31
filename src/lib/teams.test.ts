import { describe, expect, it } from "vitest";
import {
  INVITABLE_ROLES,
  TEAM_ROLES,
  hashInviteCode,
  isInvitableRole,
  isTeamRole,
  isTeamActive,
  roleAtLeast,
  teamCan,
} from "./teams";

describe("rôles d'équipe", () => {
  it("n'accepte que le vocabulaire déclaré", () => {
    for (const role of TEAM_ROLES) expect(isTeamRole(role)).toBe(true);
    expect(isTeamRole("superadmin")).toBe(false);
    expect(isTeamRole("")).toBe(false);
  });

  it("interdit de s'inviter propriétaire", () => {
    expect(isInvitableRole("owner")).toBe(false);
    for (const role of INVITABLE_ROLES) expect(isInvitableRole(role)).toBe(true);
  });

  it("ordonne les rôles du plus large au plus restreint", () => {
    expect(roleAtLeast("owner", "viewer")).toBe(true);
    expect(roleAtLeast("admin", "member")).toBe(true);
    expect(roleAtLeast("member", "admin")).toBe(false);
    expect(roleAtLeast("viewer", "member")).toBe(false);
    expect(roleAtLeast("member", "member")).toBe(true);
  });
});

describe("capacités", () => {
  it("réserve la facturation et la vie de l'équipe au propriétaire", () => {
    expect(teamCan.manageBilling("owner")).toBe(true);
    expect(teamCan.manageBilling("admin")).toBe(false);
    expect(teamCan.manageTeam("admin")).toBe(false);
  });

  it("laisse un admin gérer les membres, pas un membre", () => {
    expect(teamCan.manageMembers("admin")).toBe(true);
    expect(teamCan.manageMembers("member")).toBe(false);
    expect(teamCan.manageMembers("viewer")).toBe(false);
  });

  it("empêche un viewer de dépenser la cagnotte", () => {
    // Un viewer observe : lui laisser consommer le solde commun viderait
    // l'équipe sans qu'il ait le droit d'en gérer quoi que ce soit.
    expect(teamCan.spend("viewer")).toBe(false);
    expect(teamCan.spend("member")).toBe(true);
    expect(teamCan.spend("owner")).toBe(true);
  });
});

describe("activité d'une équipe", () => {
  const future = new Date(Date.now() + 86_400_000);
  const past = new Date(Date.now() - 86_400_000);

  it("exige un statut payant et une période non expirée", () => {
    expect(isTeamActive({ status: "active", currentPeriodEnd: future })).toBe(true);
    expect(isTeamActive({ status: "trialing", currentPeriodEnd: future })).toBe(true);
    // Sans date de fin : abonnement sans échéance connue, on ne bloque pas.
    expect(isTeamActive({ status: "active", currentPeriodEnd: null })).toBe(true);
  });

  it("refuse une période échue ou un statut non payant", () => {
    expect(isTeamActive({ status: "active", currentPeriodEnd: past })).toBe(false);
    expect(isTeamActive({ status: "past_due", currentPeriodEnd: future })).toBe(false);
    expect(isTeamActive({ status: "canceled", currentPeriodEnd: future })).toBe(false);
    expect(isTeamActive({ status: "inactive", currentPeriodEnd: null })).toBe(false);
  });
});

describe("codes d'invitation", () => {
  it("hache de façon stable et ne restitue jamais le code", () => {
    const code = "tinv_exemple";
    expect(hashInviteCode(code)).toBe(hashInviteCode(code));
    expect(hashInviteCode(code)).not.toContain(code);
    expect(hashInviteCode(code)).toHaveLength(64);
  });

  it("distingue deux codes voisins", () => {
    expect(hashInviteCode("tinv_a")).not.toBe(hashInviteCode("tinv_b"));
  });
});

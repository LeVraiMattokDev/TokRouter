import { describe, expect, it } from "vitest";
import {
  INVITABLE_ROLES,
  SPEND_PREFERENCES,
  TEAM_ROLES,
  hashInviteCode,
  isInvitableRole,
  chooseSpendingAccount,
  isSpendPreference,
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

describe("préférence de fonds", () => {
  it("n'accepte que les deux valeurs déclarées", () => {
    for (const p of SPEND_PREFERENCES) expect(isSpendPreference(p)).toBe(true);
    expect(isSpendPreference("company")).toBe(false);
    expect(isSpendPreference("")).toBe(false);
  });

  it("garde « équipe » comme défaut", () => {
    // Le défaut vaut promesse commerciale : le travail fait dans
    // l'organisation est à la charge de l'organisation. Le changer
    // silencieusement ferait payer les gens de leur poche.
    expect(SPEND_PREFERENCES[0]).toBe("team");
  });
});

describe("qui paie la requête", () => {
  const solo = { membership: null, teamCanPay: false, personalIsPaying: false };
  const inTeam = (spendFrom: "team" | "personal") => ({
    teamId: "t1",
    spendFrom,
  });

  it("hors équipe, s'en tient au solde personnel", () => {
    expect(chooseSpendingAccount(solo)).toEqual({ kind: "free" });
    expect(chooseSpendingAccount({ ...solo, personalIsPaying: true })).toEqual({
      kind: "user",
    });
  });

  it("fait payer l'équipe par défaut, même si la personne pourrait payer", () => {
    expect(
      chooseSpendingAccount({
        membership: inTeam("team"),
        teamCanPay: true,
        personalIsPaying: true,
      }),
    ).toEqual({ kind: "team", teamId: "t1" });
  });

  it("respecte le choix du solde personnel quand il peut payer", () => {
    expect(
      chooseSpendingAccount({
        membership: inTeam("personal"),
        teamCanPay: true,
        personalIsPaying: true,
      }),
    ).toEqual({ kind: "user" });
  });

  it("bascule sur l'autre fonds plutôt que de bloquer", () => {
    // Cagnotte à sec : le solde personnel prend le relais.
    expect(
      chooseSpendingAccount({
        membership: inTeam("team"),
        teamCanPay: false,
        personalIsPaying: true,
      }),
    ).toEqual({ kind: "user" });
    // Et réciproquement.
    expect(
      chooseSpendingAccount({
        membership: inTeam("personal"),
        teamCanPay: true,
        personalIsPaying: false,
      }),
    ).toEqual({ kind: "team", teamId: "t1" });
  });

  it("ne retombe en gratuit que si personne ne peut payer", () => {
    for (const spendFrom of ["team", "personal"] as const) {
      expect(
        chooseSpendingAccount({
          membership: inTeam(spendFrom),
          teamCanPay: false,
          personalIsPaying: false,
        }),
      ).toEqual({ kind: "free" });
    }
  });
});

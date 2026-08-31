import { describe, expect, it } from "vitest";
import { isPayingPeriod } from "./billing-period";

// Instant fixe : cette règle décide qui garde ses droits, elle ne doit pas
// dépendre de l'heure à laquelle la suite tourne.
const NOW = Date.UTC(2026, 7, 31, 12, 0, 0);
const soon = new Date(NOW + 86_400_000);
const past = new Date(NOW - 1);

describe("isPayingPeriod", () => {
  it("accepte les statuts payants dont la période court encore", () => {
    expect(isPayingPeriod("active", soon, NOW)).toBe(true);
    expect(isPayingPeriod("trialing", soon, NOW)).toBe(true);
  });

  it("ne coupe pas l'accès quand aucune échéance n'est connue", () => {
    // Une donnée absente n'est pas une preuve d'impayé.
    expect(isPayingPeriod("active", null, NOW)).toBe(true);
  });

  it("refuse une période échue, même d'une milliseconde", () => {
    expect(isPayingPeriod("active", past, NOW)).toBe(false);
    expect(isPayingPeriod("active", new Date(NOW), NOW)).toBe(false);
  });

  it("refuse tout statut non payant", () => {
    for (const status of ["past_due", "canceled", "unpaid", "incomplete", "inactive", ""]) {
      expect(isPayingPeriod(status, soon, NOW)).toBe(false);
    }
  });
});

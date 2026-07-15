import { describe, expect, it } from "vitest";
import {
  ADMIN_FORCED_PREFIX,
  isAdminForcedSubscription,
  isStripeCustomerMissing,
  isStripeResourceMissing,
} from "./stripe";

describe("isAdminForcedSubscription", () => {
  it("recognizes admin-forced subscription ids", () => {
    expect(isAdminForcedSubscription(`${ADMIN_FORCED_PREFIX}abc123`)).toBe(true);
  });

  it("rejects real Stripe subscription ids", () => {
    expect(isAdminForcedSubscription("sub_1PxYzABC123")).toBe(false);
  });
});

describe("isStripeResourceMissing", () => {
  it("detects Stripe's resource_missing error code", () => {
    expect(isStripeResourceMissing({ code: "resource_missing" })).toBe(true);
  });

  it("returns false for unrelated errors", () => {
    expect(isStripeResourceMissing(new Error("network error"))).toBe(false);
    expect(isStripeResourceMissing(null)).toBe(false);
    expect(isStripeResourceMissing({ code: "card_declined" })).toBe(false);
  });
});

describe("isStripeCustomerMissing", () => {
  it("detects a missing customer specifically (not just any missing resource)", () => {
    expect(
      isStripeCustomerMissing({ code: "resource_missing", param: "customer" }),
    ).toBe(true);
  });

  it("does not confuse a missing price/product with a missing customer", () => {
    expect(
      isStripeCustomerMissing({ code: "resource_missing", param: "price" }),
    ).toBe(false);
  });
});

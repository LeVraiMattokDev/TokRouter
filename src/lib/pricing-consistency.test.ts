import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TOPUP_MAX_EUROS, TOPUP_MIN_EUROS } from "./pricing";

/**
 * These are source-level checks, not runtime ones: they make sure the
 * /pricing (which also handles the authenticated
 * subscribe/upgrade flow — /subscribe is just a redirect to it) read plans
 * through the same `@/lib/pricing` accessor instead of each running their
 * own drizzle query, which is how these pages silently drifted apart before
 * (see git history). A real end-to-end check would need a disposable
 * database, which isn't available in this environment (see
 * PRICING_AND_CREDITS.md).
 */

function readSource(relativePath: string): string {
  return readFileSync(path.resolve(__dirname, "../..", relativePath), "utf8");
}

describe("pricing source consistency", () => {
  it("landing page does not reintroduce a second plans query", () => {
    const source = readSource("src/app/[locale]/page.tsx");
    expect(source).not.toMatch(/getActivePlans|getPublicPricingData/);
    expect(source).not.toMatch(/from ["']@\/lib\/pricing["']/);
  });

  it("/pricing sources plans from the shared pricing module", () => {
    const source = readSource("src/app/[locale]/pricing/page.tsx");
    expect(source).toMatch(/getPublicPricingData/);
    expect(source).toMatch(/from ["']@\/lib\/pricing["']/);
  });

  it("/subscribe is a redirect to /pricing, not a second copy of the plans grid", () => {
    const source = readSource("src/app/[locale]/subscribe/page.tsx");
    expect(source).toMatch(/redirect\(/);
    expect(source).toMatch(/["']\/pricing["']/);
    // Regression guard: a second full plans grid must not silently reappear here.
    expect(source).not.toMatch(/getActivePlans|getPublicPricingData/);
  });

  it("the Stripe top-up route enforces the same min/max exported for display", () => {
    const source = readSource("src/app/api/stripe/topup/route.ts");
    expect(source).toMatch(/TOPUP_MIN_EUROS/);
    expect(source).toMatch(/TOPUP_MAX_EUROS/);
    // Sanity on the values themselves, so a silent edit to pricing.ts is caught.
    expect(TOPUP_MIN_EUROS).toBeLessThan(TOPUP_MAX_EUROS);
    expect(TOPUP_MIN_EUROS).toBeGreaterThan(0);
  });
});

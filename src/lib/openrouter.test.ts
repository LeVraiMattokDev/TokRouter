import { describe, expect, it } from "vitest";
import { estimateDisplayRates } from "./openrouter";

describe("estimateDisplayRates", () => {
  it("applies the margin on the catalog price when no custom price is set", () => {
    const { promptRate, completionRate } = estimateDisplayRates(
      {
        promptPrice: "0.000001", // 1 USD / million tokens
        completionPrice: "0.000002", // 2 USD / million tokens
        promptCreditPrice: null,
        completionCreditPrice: null,
      },
      30, // 30% margin
    );
    expect(promptRate).toBeCloseTo(1 * 1.3, 8);
    expect(completionRate).toBeCloseTo(2 * 1.3, 8);
  });

  it("prefers a custom credit price over the catalog price + margin", () => {
    const { promptRate, completionRate } = estimateDisplayRates(
      {
        promptPrice: "0.000001",
        completionPrice: "0.000002",
        promptCreditPrice: "5", // admin override
        completionCreditPrice: null,
      },
      30,
    );
    expect(promptRate).toBe(5);
    // Falls back to catalog + margin when only one side is overridden.
    expect(completionRate).toBeCloseTo(2 * 1.3, 8);
  });

  it("returns null rates when no price is known at all", () => {
    const { promptRate, completionRate } = estimateDisplayRates(
      {
        promptPrice: null,
        completionPrice: null,
        promptCreditPrice: null,
        completionCreditPrice: null,
      },
      30,
    );
    expect(promptRate).toBeNull();
    expect(completionRate).toBeNull();
  });

  it("treats a 0% margin as a pass-through of the catalog price", () => {
    const { promptRate } = estimateDisplayRates(
      {
        promptPrice: "0.000004",
        completionPrice: null,
        promptCreditPrice: null,
        completionCreditPrice: null,
      },
      0,
    );
    expect(promptRate).toBeCloseTo(4, 8);
  });
});

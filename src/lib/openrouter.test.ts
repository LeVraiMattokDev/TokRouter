import { describe, expect, it } from "vitest";
import {
  customModelNeedsExplicitPricing,
  estimateDisplayRates,
  supportsImageInput,
  supportsReasoning,
  supportsToolCalling,
} from "./openrouter";

describe("custom provider billing preflight", () => {
  it("requires an explicit price before a custom provider can be called", () => {
    expect(customModelNeedsExplicitPricing({
      providerId: "provider-id",
      promptCreditPrice: null,
      completionCreditPrice: null,
    })).toBe(true);
    expect(customModelNeedsExplicitPricing({
      providerId: "provider-id",
      promptCreditPrice: "1.25",
      completionCreditPrice: null,
    })).toBe(true);
    expect(customModelNeedsExplicitPricing({
      providerId: "provider-id",
      promptCreditPrice: "1.25",
      completionCreditPrice: "4.5",
    })).toBe(false);
    expect(customModelNeedsExplicitPricing({
      providerId: null,
      promptCreditPrice: null,
      completionCreditPrice: null,
    })).toBe(false);
  });
});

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

describe("supportsImageInput", () => {
  it("is true only when OpenRouter explicitly lists 'image' as an input modality", () => {
    expect(supportsImageInput({ architecture: { input_modalities: ["text", "image"] } })).toBe(true);
  });

  it("is false for a text-only model, never guessed from its name", () => {
    // A model literally named "vision-something" but reporting text-only
    // input must NOT be flagged — the name is not a source of truth.
    expect(supportsImageInput({ architecture: { input_modalities: ["text"] } })).toBe(false);
  });

  it("defaults to false when architecture data is missing", () => {
    expect(supportsImageInput({})).toBe(false);
    expect(supportsImageInput({ architecture: {} })).toBe(false);
  });
});

describe("supportsToolCalling", () => {
  it("is true only when OpenRouter explicitly lists 'tools' as a supported parameter", () => {
    expect(supportsToolCalling({ supported_parameters: ["temperature", "tools"] })).toBe(true);
  });

  it("is false when 'tools' is absent from supported_parameters, never guessed from the name", () => {
    // A model literally named "agent-something" but not reporting tool
    // support must NOT be flagged — the name is not a source of truth.
    expect(supportsToolCalling({ supported_parameters: ["temperature"] })).toBe(false);
  });

  it("defaults to false when supported_parameters data is missing", () => {
    expect(supportsToolCalling({})).toBe(false);
    expect(supportsToolCalling({ supported_parameters: [] })).toBe(false);
  });
});

describe("supportsReasoning", () => {
  it("exposes only explicit reasoning capabilities from the provider catalog", () => {
    expect(supportsReasoning({ supported_parameters: ["reasoning"] })).toBe(true);
    expect(supportsReasoning({ supported_parameters: ["include_reasoning"] })).toBe(true);
    expect(supportsReasoning({ supported_parameters: ["temperature"] })).toBe(false);
    expect(supportsReasoning({})).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { checkModelToolSupport } from "./model-gate.js";
import type { CatalogEntry } from "../api/catalog.js";

function entry(overrides: Partial<CatalogEntry> = {}): CatalogEntry {
  return {
    id: "some/model",
    display_name: "Some Model",
    category: null,
    context_length: null,
    prompt_credit_price_per_million: null,
    completion_credit_price_per_million: null,
    supports_images: false,
    supports_tools: false,
    free_tier_access: false,
    ...overrides,
  };
}

describe("checkModelToolSupport", () => {
  it("is always ok when the turn has no tools to send, regardless of model capability", () => {
    const catalog = [entry({ id: "no-tools/model", supports_tools: false })];
    expect(checkModelToolSupport("no-tools/model", catalog, false)).toEqual({ kind: "ok" });
  });

  it("is ok when tools are requested and the model supports them", () => {
    const catalog = [entry({ id: "tools/model", supports_tools: true })];
    expect(checkModelToolSupport("tools/model", catalog, true)).toEqual({ kind: "ok" });
  });

  it("flags no-tool-support when tools are requested and the model doesn't support them", () => {
    const catalog = [entry({ id: "no-tools/model", supports_tools: false })];
    expect(checkModelToolSupport("no-tools/model", catalog, true)).toEqual({
      kind: "no-tool-support",
      modelId: "no-tools/model",
    });
  });

  it("never blocks on a model absent from the catalog — treated as unknown, not denied", () => {
    expect(checkModelToolSupport("mystery/model", [], true)).toEqual({ kind: "unknown-model" });
  });

  it("never guesses capability from the model's id/name — only from the catalog's supports_tools field", () => {
    // A model literally named "agent-tools" but reporting no tool support must be flagged, not waved through by name.
    const catalog = [entry({ id: "vendor/agent-tools-pro", supports_tools: false })];
    expect(checkModelToolSupport("vendor/agent-tools-pro", catalog, true)).toEqual({
      kind: "no-tool-support",
      modelId: "vendor/agent-tools-pro",
    });
  });
});

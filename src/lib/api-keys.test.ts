import { describe, expect, it } from "vitest";
import { hashKey } from "./api-keys";

describe("hashKey", () => {
  it("is deterministic", () => {
    expect(hashKey("sk-tok-abc123")).toBe(hashKey("sk-tok-abc123"));
  });

  it("produces different hashes for different keys", () => {
    expect(hashKey("sk-tok-abc123")).not.toBe(hashKey("sk-tok-abc124"));
  });

  it("never returns the plaintext key", () => {
    const key = "sk-tok-super-secret-value";
    expect(hashKey(key)).not.toContain(key);
  });

  it("returns a 64-char hex sha256 digest", () => {
    expect(hashKey("anything")).toMatch(/^[a-f0-9]{64}$/);
  });
});

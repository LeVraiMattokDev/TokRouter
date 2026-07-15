import { beforeAll, describe, expect, it } from "vitest";

describe("encryptSecret / decryptSecret", () => {
  beforeAll(() => {
    process.env.PROVIDER_KEY_ENCRYPTION_SECRET = "test-secret-do-not-use-in-prod";
  });

  it("round-trips a plaintext value", async () => {
    const { encryptSecret, decryptSecret } = await import("./crypto");
    const plaintext = "sk-super-secret-provider-key";
    const encrypted = encryptSecret(plaintext);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptSecret(encrypted)).toBe(plaintext);
  });

  it("produces different ciphertext for the same plaintext each time (random IV)", async () => {
    const { encryptSecret } = await import("./crypto");
    const a = encryptSecret("same-value");
    const b = encryptSecret("same-value");
    expect(a).not.toBe(b);
  });

  it("throws on a tampered ciphertext instead of silently returning wrong data", async () => {
    const { encryptSecret, decryptSecret } = await import("./crypto");
    const encrypted = encryptSecret("sensitive");
    const [iv, tag, data] = encrypted.split(".");
    const tampered = [iv, tag, data.slice(0, -2) + "AA"].join(".");
    expect(() => decryptSecret(tampered)).toThrow();
  });
});

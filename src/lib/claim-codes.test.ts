import { describe, expect, it } from "vitest";
import { generateClaimCode, normalizeClaimCode } from "./claim-codes";

describe("normalizeClaimCode", () => {
  it("uppercases and strips whitespace", () => {
    expect(normalizeClaimCode(" abcd-1234-efgh ")).toBe("ABCD-1234-EFGH");
  });

  it("removes internal spaces", () => {
    expect(normalizeClaimCode("ab cd 12")).toBe("ABCD12");
  });

  it("is idempotent", () => {
    const once = normalizeClaimCode("Some-Code");
    expect(normalizeClaimCode(once)).toBe(once);
  });
});

describe("generateClaimCode", () => {
  it("produces a code in the XXXX-XXXX-XXXX shape", () => {
    const code = generateClaimCode();
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  });

  it("never contains ambiguous characters (0/O/1/I)", () => {
    for (let i = 0; i < 50; i++) {
      const code = generateClaimCode();
      expect(code).not.toMatch(/[01OI]/);
    }
  });

  it("is normalized by construction (idempotent under normalizeClaimCode)", () => {
    const code = generateClaimCode();
    expect(normalizeClaimCode(code)).toBe(code);
  });
});

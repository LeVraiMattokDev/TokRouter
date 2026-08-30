import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const verifyApiKey = vi.fn();
const checkPinllmEntitlementRateLimit = vi.fn();
const issuePinllmEntitlement = vi.fn();

vi.mock("@/lib/api-keys", () => ({ verifyApiKey }));
vi.mock("@/lib/rate-limit", () => ({
  checkPinllmEntitlementRateLimit,
  rateLimitHeaders: () => ({ "X-RateLimit-Limit": "30" }),
}));
vi.mock("@/lib/pinllm-entitlements", () => ({ issuePinllmEntitlement }));

const { GET } = await import("./route");

describe("GET /api/v1/pinllm/permissions", () => {
  beforeEach(() => vi.resetAllMocks());

  it("only accepts the declared capability and sensitive action allowlist", async () => {
    const response = await GET(new NextRequest("https://example.test/api/v1/pinllm/permissions?capability=local_tools&action=read_file"));
    expect(response.status).toBe(400);
    expect(verifyApiKey).not.toHaveBeenCalled();
  });

  it("allows local tool actions only when the signed entitlement includes pinCode", async () => {
    verifyApiKey.mockResolvedValue({ id: "api-key-id", userId: "user-id" });
    checkPinllmEntitlementRateLimit.mockResolvedValue({
      allowed: true,
      limit: 30,
      remaining: 29,
      resetAt: new Date(1_760_000_000_000),
    });
    issuePinllmEntitlement.mockResolvedValue({
      status: "active",
      featureCodes: ["manualModels", "pinCode"],
      expiresAt: 1_760_000_900_000,
    });

    const response = await GET(new NextRequest("https://example.test/api/v1/pinllm/permissions?capability=local_tools&action=edit_file", {
      headers: { Authorization: "Bearer sk-tok-test" },
    }));

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      contractVersion: 1,
      allowed: true,
      expiresAt: 1_760_000_900_000,
      reasonCode: "pin_code_entitled",
    });
  });
});

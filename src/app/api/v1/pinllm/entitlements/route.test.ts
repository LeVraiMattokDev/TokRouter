import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const verifyApiKey = vi.fn();
const checkPinllmEntitlementRateLimit = vi.fn();
const issuePinllmEntitlement = vi.fn();

vi.mock("@/lib/api-keys", () => ({ verifyApiKey }));
vi.mock("@/lib/rate-limit", () => ({
  checkPinllmEntitlementRateLimit,
  rateLimitHeaders: () => ({ "X-RateLimit-Limit": "30", "X-RateLimit-Remaining": "29", "X-RateLimit-Reset": "1760000000" }),
}));
vi.mock("@/lib/pinllm-entitlements", () => ({ issuePinllmEntitlement }));

const { GET } = await import("./route");

describe("GET /api/v1/pinllm/entitlements", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("uses the existing API key verifier and returns the documented OpenAI error for an invalid key", async () => {
    verifyApiKey.mockResolvedValue(null);
    const response = await GET(new NextRequest("https://example.test/api/v1/pinllm/entitlements"));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "invalid_api_key" } });
  });

  it("uses an independent rate-limit namespace and preserves TokRouter headers", async () => {
    verifyApiKey.mockResolvedValue({ id: "api-key-id", userId: "user-id" });
    checkPinllmEntitlementRateLimit.mockResolvedValue({
      allowed: false,
      limit: 30,
      remaining: 0,
      resetAt: new Date(1_760_000_000_000),
    });
    const request = new NextRequest("https://example.test/api/v1/pinllm/entitlements", {
      headers: { Authorization: "Bearer sk-tok-test" },
    });
    const response = await GET(request);
    expect(checkPinllmEntitlementRateLimit).toHaveBeenCalledWith("pinllm-entitlement:api-key-id");
    expect(response.status).toBe(429);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("30");
  });

  it("does not return inactive when signing is temporarily unavailable", async () => {
    verifyApiKey.mockResolvedValue({ id: "api-key-id", userId: "user-id" });
    checkPinllmEntitlementRateLimit.mockResolvedValue({
      allowed: true,
      limit: 30,
      remaining: 29,
      resetAt: new Date(1_760_000_000_000),
    });
    issuePinllmEntitlement.mockRejectedValue(new Error("missing signing key"));
    const response = await GET(new NextRequest("https://example.test/api/v1/pinllm/entitlements", {
      headers: { Authorization: "Bearer sk-tok-test" },
    }));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "entitlements_unavailable" } });
  });
});


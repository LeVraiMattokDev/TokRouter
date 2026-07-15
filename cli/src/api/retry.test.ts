import { describe, expect, it } from "vitest";
import { decideRetry } from "./retry.js";

describe("decideRetry", () => {
  it("retries once on a 429 with the server's Retry-After duration", () => {
    expect(decideRetry(1, { status: 429, retryAfterSeconds: 5 })).toEqual({ shouldRetry: true, waitMs: 5000 });
  });

  it("defaults to 1 second when the server sends no Retry-After", () => {
    expect(decideRetry(1, { status: 429 })).toEqual({ shouldRetry: true, waitMs: 1000 });
  });

  it("does not retry a second time once maxAttempts is reached", () => {
    expect(decideRetry(2, { status: 429, retryAfterSeconds: 5 })).toEqual({ shouldRetry: false });
  });

  it("does not retry non-429 errors at all", () => {
    expect(decideRetry(1, { status: 401 })).toEqual({ shouldRetry: false });
    expect(decideRetry(1, { status: 500 })).toEqual({ shouldRetry: false });
    expect(decideRetry(1, {})).toEqual({ shouldRetry: false });
  });

  it("respects a custom maxAttempts", () => {
    expect(decideRetry(1, { status: 429, retryAfterSeconds: 1 }, 3)).toEqual({ shouldRetry: true, waitMs: 1000 });
    expect(decideRetry(2, { status: 429, retryAfterSeconds: 1 }, 3)).toEqual({ shouldRetry: true, waitMs: 1000 });
    expect(decideRetry(3, { status: 429, retryAfterSeconds: 1 }, 3)).toEqual({ shouldRetry: false });
  });

  it("never returns a negative wait time even on a malformed Retry-After", () => {
    expect(decideRetry(1, { status: 429, retryAfterSeconds: -10 })).toEqual({ shouldRetry: true, waitMs: 0 });
  });
});

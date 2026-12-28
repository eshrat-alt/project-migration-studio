import { describe, expect, it } from "vitest";
import { isProductImageUrl } from "@/lib/image-url";
import { checkRateLimit } from "@/lib/rate-limit.server";
import { buildCsp } from "@/lib/security-headers.server";

describe("image URL validation", () => {
  it("accepts only our own product image route", () => {
    expect(isProductImageUrl("/api/public/product-image/04aa208d-6911-41db-aa8c-dab744594018")).toBe(true);
    expect(isProductImageUrl("/api/public/product-image/04aa208d-6911-41db-aa8c-dab744594018.jpg")).toBe(true);
    expect(isProductImageUrl("https://evil.example.com/x.jpg")).toBe(false);
    expect(isProductImageUrl("javascript:alert(1)")).toBe(false);
    expect(isProductImageUrl("/api/public/product-image/not-a-uuid")).toBe(false);
  });
});

describe("rate limiting", () => {
  it("allows up to the limit then blocks until the window passes", () => {
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit(key, 3, 60_000).allowed).toBe(true);
    }
    const blocked = checkRateLimit(key, 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);
  });
});

describe("security headers", () => {
  it("never allows unsafe-eval in production CSP", () => {
    expect(buildCsp(true)).not.toContain("unsafe-eval");
    expect(buildCsp(true)).toContain("upgrade-insecure-requests");
    expect(buildCsp(true)).toContain("frame-ancestors 'none'");
  });

  it("allows unsafe-eval only for local Vite dev", () => {
    expect(buildCsp(false)).toContain("unsafe-eval");
    expect(buildCsp(false)).not.toContain("upgrade-insecure-requests");
  });
});

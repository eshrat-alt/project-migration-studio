import { afterEach, describe, expect, it, vi } from "vitest";
import { cached, cacheStats, invalidateCache } from "@/lib/cache.server";
import { CircuitBreaker } from "@/lib/circuit-breaker";
import { logInfo } from "@/lib/logger.server";
import { pageBounds, pageCount } from "@/lib/pagination";
import { escapeLike } from "@/lib/search";

describe("circuit breaker", () => {
  it("opens after consecutive failures and blocks calls during cooldown", () => {
    const t0 = Date.now();
    const breaker = new CircuitBreaker("test", { failureThreshold: 2, cooldownMs: 1000 });
    expect(breaker.canAttempt(t0)).toBe(true);
    breaker.onFailure(t0);
    expect(breaker.state).toBe("closed");
    breaker.onFailure(t0 + 10);
    expect(breaker.state).toBe("open");
    expect(breaker.canAttempt(t0 + 500)).toBe(false);
  });

  it("allows a single half-open trial after cooldown and closes on success", () => {
    const t0 = Date.now();
    const breaker = new CircuitBreaker("test", { failureThreshold: 1, cooldownMs: 1000 });
    breaker.onFailure(t0);
    expect(breaker.canAttempt(t0 + 1500)).toBe(true);
    expect(breaker.canAttempt(t0 + 1500)).toBe(false); // only one trial at a time
    breaker.onSuccess();
    expect(breaker.state).toBe("closed");
    expect(breaker.canAttempt(t0 + 1600)).toBe(true);
  });

  it("re-opens immediately when the half-open trial fails", () => {
    const t0 = Date.now();
    const breaker = new CircuitBreaker("test", { failureThreshold: 3, cooldownMs: 1000 });
    breaker.onFailure(t0);
    breaker.onFailure(t0);
    breaker.onFailure(t0);
    expect(breaker.canAttempt(t0 + 2000)).toBe(true);
    breaker.onFailure(t0 + 2000);
    expect(breaker.state).toBe("open");
    expect(breaker.canAttempt(t0 + 2500)).toBe(false);
  });
});

describe("TTL cache", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("serves cached values until TTL expires, then reloads", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    let calls = 0;
    const loader = async () => ++calls;
    const key = `ttl-${Math.random()}`;

    expect(await cached(key, 1000, ["t1"], loader)).toBe(1);
    expect(await cached(key, 1000, ["t1"], loader)).toBe(1);
    vi.advanceTimersByTime(1001);
    expect(await cached(key, 1000, ["t1"], loader)).toBe(2);
  });

  it("invalidates entries by tag", async () => {
    let calls = 0;
    const loader = async () => ++calls;
    const tag = `tag-${Math.random()}`;
    const key = `tagged-${Math.random()}`;

    expect(await cached(key, 60_000, [tag], loader)).toBe(1);
    invalidateCache(tag);
    expect(await cached(key, 60_000, [tag], loader)).toBe(2);
    expect(cacheStats().entries).toBeGreaterThanOrEqual(1);
  });
});

describe("pagination helpers", () => {
  it("computes bounded offsets and rejects unknown page sizes", () => {
    expect(pageBounds(1, 20)).toEqual({ limit: 20, offset: 0 });
    expect(pageBounds(3, 50)).toEqual({ limit: 50, offset: 100 });
    expect(pageBounds(0, 999)).toEqual({ limit: 20, offset: 0 });
  });

  it("computes the page count with a minimum of one page", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(1, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });
});

describe("search escaping", () => {
  it("escapes PostgREST ilike wildcards", () => {
    expect(escapeLike("rose")).toBe("rose");
    expect(escapeLike("50%_off,now")).toBe("50\\%\\_off\\,now");
  });
});

describe("structured logging", () => {
  it("redacts sensitive keys and secret-looking values", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    logInfo("test_event", {
      password: "hunter2",
      apiKey: "abc",
      nested: { authorization: "Bearer x", safe: "ok" },
      text: "token sk_live_1234567890",
    });
    const line = spy.mock.calls[0]?.[0] as string;
    spy.mockRestore();
    expect(line).toContain('"password":"[redacted]"');
    expect(line).toContain('"apiKey":"[redacted]"');
    expect(line).toContain('"authorization":"[redacted]"');
    expect(line).toContain('"safe":"ok"');
    expect(line).not.toContain("hunter2");
    expect(line).not.toContain("sk_live_1234567890");
    const parsed = JSON.parse(line);
    expect(parsed.level).toBe("info");
    expect(parsed.ts).toBeTruthy();
  });
});

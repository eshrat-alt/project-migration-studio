// Sliding-window rate limiter (in-process, bounded memory).
// Per-instance only: multi-instance production needs a shared store (Redis/Upstash).
import { logWarn } from "./logger.server";

const buckets = new Map<string, number[]>();
const MAX_KEYS = 5000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfter: number;
}

export function checkRateLimit(key: string, max: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  if (buckets.size > MAX_KEYS) {
    for (const [k, times] of buckets) {
      if (times.length === 0 || (times[times.length - 1] ?? 0) <= now - windowMs) buckets.delete(k);
    }
    if (buckets.size > MAX_KEYS) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
  }

  const previous = buckets.get(key) ?? [];
  const recent = previous.filter((t) => t > now - windowMs);
  if (recent.length >= max) {
    buckets.set(key, recent);
    logWarn("rate_limit_exceeded", { action: key.split(":")[0] });
    return {
      allowed: false,
      remaining: 0,
      retryAfter: Math.max(1, Math.ceil(((recent[0] ?? now) + windowMs - now) / 1000)),
    };
  }
  recent.push(now);
  buckets.set(key, recent);
  return { allowed: true, remaining: max - recent.length, retryAfter: 0 };
}

export function clientIp(request: Request | undefined): string {
  if (!request) return "unknown";
  const cf = request.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

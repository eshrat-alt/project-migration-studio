import { createMiddleware } from "@tanstack/react-start";

/** Function middleware enforcing a per-IP sliding-window rate limit. */
export function rateLimit(action: string, max: number, windowMs: number) {
  return createMiddleware({ type: "function" }).server(async ({ next }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { checkRateLimit, clientIp } = await import("./rate-limit.server");
    const ip = clientIp(getRequest());
    const result = checkRateLimit(`${action}:${ip}`, max, windowMs);
    if (!result.allowed) {
      throw new Error(`Too many requests. Please try again in ${result.retryAfter} seconds.`);
    }
    return next();
  });
}

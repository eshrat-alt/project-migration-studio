// Structured JSON logging with request IDs. Server-only.
// Never logs secrets, tokens, cookies or passwords: keys matching sensitive
// names are redacted before serialization.
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

const requestStore = new AsyncLocalStorage<{ requestId: string }>();

export function getRequestId(): string | undefined {
  return requestStore.getStore()?.requestId;
}

export function newRequestId(): string {
  return randomUUID();
}

export function withRequestId<T>(requestId: string, fn: () => T): T {
  return requestStore.run({ requestId }, fn);
}

const SENSITIVE_KEY = /password|passwd|token|secret|authorization|cookie|api[-_]?key|credential/i;
const SECRET_VALUE = /(?:^|\s)(?:sk_|pk_live_|sb_secret_|eyJ[A-Za-z0-9_-]{10,}\.)/i;

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[truncated]";
  if (value instanceof Error) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (Array.isArray(value)) return value.slice(0, 25).map((v) => sanitize(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      out[key] = SENSITIVE_KEY.test(key) ? "[redacted]" : sanitize(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && SECRET_VALUE.test(value)) return "[redacted]";
  return value;
}

export type LogLevel = "info" | "warn" | "error";

export function log(level: LogLevel, event: string, data?: Record<string, unknown>): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    requestId: getRequestId() ?? null,
    event,
    ...(data ? { data: sanitize(data) } : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logInfo = (event: string, data?: Record<string, unknown>) => log("info", event, data);
export const logWarn = (event: string, data?: Record<string, unknown>) => log("warn", event, data);
export const logError = (event: string, data?: Record<string, unknown>) => log("error", event, data);

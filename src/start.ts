import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";
import { getRequest, setResponseHeader } from "@tanstack/react-start/server";
import { clerkMiddleware } from "@clerk/tanstack-react-start/server";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import { logError, logInfo, newRequestId, withRequestId } from "./lib/logger.server";
import { recordLatency } from "./lib/metrics.server";
import { isCrossOrigin, securityHeaders, withResponseHeaders } from "./lib/security-headers.server";

// Outermost middleware: request ID, structured access logs, latency metrics,
// security headers and a same-origin-only CORS policy.
const observabilityMiddleware = createMiddleware().server(async ({ next }) => {
  const requestId = newRequestId();
  const request = getRequest();
  const started = Date.now();

  return withRequestId(requestId, async () => {
    if (request?.method === "OPTIONS" && isCrossOrigin(request)) {
      return new Response(null, { status: 403 });
    }
    const response = await next();
    const durationMs = Date.now() - started;
    // SSR responses are streamed with immutable headers; TanStack's header store
    // is the supported way to add response headers for rendered pages.
    const headers: Record<string, string> = {
      ...securityHeaders(process.env["NODE_ENV"] === "production"),
      "x-request-id": requestId,
      "x-response-time-ms": String(durationMs),
    };
    try {
      for (const [name, value] of Object.entries(headers)) setResponseHeader(name, value);
    } catch {
      // Outside an SSR render (e.g. static asset) — fall back to mutating when possible.
    }
    const out = withResponseHeaders(response, (h) => {
      for (const [name, value] of Object.entries(headers)) h.set(name, value);
    });
    recordLatency(durationMs);
    if (request) {
      const path = new URL(request.url).pathname;
      if (!path.startsWith("/api/public/product-image/")) {
        logInfo("http_request", {
          method: request.method,
          path,
          status: out instanceof Response ? out.status : 200,
          duration_ms: durationMs,
        });
      }
    }
    return out;
  });
});

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    // Pass through intentional HTTP responses (redirects, notFound, 4xx).
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    logError("unhandled_error", { error });
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [observabilityMiddleware, errorMiddleware, csrfMiddleware, clerkMiddleware()],
}));

// Security header values applied at the server/deployment layer (Vite dev
// server.headers and vercel.json headers), never by rebuilding a streaming
// Response. Same-origin only: no Access-Control-Allow-Origin wildcard.
export function buildCsp(isProd: boolean): string {
  const clerk = "https://*.clerk.accounts.dev https://*.clerk.com https://clerk.com";
  const supabase = "https://*.supabase.co";
  const fonts = "https://fonts.googleapis.com https://fonts.gstatic.com";
  return [
    "default-src 'self'",
    // Clerk injects inline scripts; Vite dev needs unsafe-eval for HMR.
    `script-src 'self' 'unsafe-inline' blob: ${isProd ? "" : "'unsafe-eval' "}${clerk} https://cdn.protect.clerk.com https://challenges.cloudflare.com https://accounts.google.com`,
    "worker-src 'self' blob:",
    `style-src 'self' 'unsafe-inline' ${fonts}`,
    `font-src 'self' data: ${fonts}`,
    `img-src 'self' data: blob: ${clerk} https://img.clerk.com ${supabase}`,
    `connect-src 'self' ${clerk} https://*.protect.clerk.com:* https://clerk-telemetry.com ${supabase} ${fonts} https://challenges.cloudflare.com`,
    `frame-src 'self' ${clerk} https://challenges.cloudflare.com https://accounts.google.com`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProd ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function securityHeaders(isProd: boolean): Record<string, string> {
  return {
    "Content-Security-Policy": buildCsp(isProd),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "X-DNS-Prefetch-Control": "off",
    ...(isProd
      ? { "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload" }
      : {}),
  };
}

/** Returns true when a request's Origin differs from its host. */
export function isCrossOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host.toLowerCase() !== new URL(request.url).host.toLowerCase();
  } catch {
    return true;
  }
}

/** Set headers in place only. Rebuilding a streaming SSR Response breaks its body. */
export function withResponseHeaders<T>(
  response: T,
  apply: (headers: Headers) => void,
): T {
  if (response instanceof Response) {
    try {
      apply(response.headers);
    } catch {
      // Headers are immutable on this response; server/deployment config sets them instead.
    }
  }
  return response;
}

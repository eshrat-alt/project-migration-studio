#!/usr/bin/env node
// Post-deploy smoke test: run against a local or deployed URL.
// Usage: node scripts/smoke-test.mjs [baseUrl]   (default http://localhost:3000)
// Exit code 0 = all checks passed; 1 = at least one failure.

const base = (process.argv[2] || process.env.SMOKE_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

async function check(name, fn) {
  try {
    await fn();
  } catch (error) {
    record(name, false, error instanceof Error ? error.message : String(error));
  }
}

await check("health endpoint", async () => {
  const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(15_000) });
  const body = await res.json().catch(() => ({}));
  record("health endpoint", res.status === 200 && body.status === "ok" && body.db === "ok", `status=${res.status} db=${body.db}`);
});

for (const path of ["/", "/shop", "/categories", "/about", "/contact"]) {
  await check(`page ${path}`, async () => {
    const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(20_000) });
    const html = await res.text();
    const csp = res.headers.get("content-security-policy") || "";
    const headersOk =
      csp.includes("frame-ancestors 'none'") &&
      res.headers.get("x-content-type-options") === "nosniff" &&
      res.headers.get("x-frame-options") === "DENY";
    record(
      `page ${path}`,
      res.status === 200 && headersOk && html.length > 1000,
      `status=${res.status} bytes=${html.length} headers=${headersOk ? "ok" : "missing"}`,
    );
  });
}

await check("admin requires sign-in", async () => {
  const res = await fetch(`${base}/admin`, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
  const location = res.headers.get("location") || "";
  const html = res.status >= 300 ? "" : await res.text();
  const leaked = html.includes("Sales Overview") || html.includes("Recent orders");
  const redirected = res.status >= 300 && res.status < 400 && location.includes("sign-in");
  record("admin requires sign-in", !leaked && (redirected || res.status === 200), `status=${res.status} location=${location || "-"}`);
});

await check("cross-origin preflight blocked", async () => {
  const res = await fetch(`${base}/`, {
    method: "OPTIONS",
    headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" },
    signal: AbortSignal.timeout(15_000),
  });
  record("cross-origin preflight blocked", res.status === 403, `status=${res.status}`);
});

await check("static assets", async () => {
  const assets = ["/og-image.jpg", "/images/hero-trio-1200.webp", "/robots.txt"];
  const statuses = [];
  for (const asset of assets) {
    const res = await fetch(`${base}${asset}`, { signal: AbortSignal.timeout(20_000) });
    statuses.push(`${asset}:${res.status}`);
  }
  record("static assets", statuses.every((s) => s.endsWith(":200")), statuses.join(" "));
});

await check("request id header", async () => {
  const res = await fetch(`${base}/`, { signal: AbortSignal.timeout(20_000) });
  record("request id header", Boolean(res.headers.get("x-request-id")), res.headers.get("x-request-id") || "missing");
});

await check("unknown route returns 404", async () => {
  const res = await fetch(`${base}/definitely-not-a-real-page`, { signal: AbortSignal.timeout(20_000) });
  record("unknown route returns 404", res.status === 404, `status=${res.status}`);
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed against ${base}`);
process.exit(failed.length === 0 ? 0 : 1);

// Guard for integration tests.
//
// Integration tests create and delete real rows, so they must only ever run
// against a dedicated staging/test Supabase project. This module is pure
// (no network, no database driver) so its rules can be unit-tested.
//
// Rules enforced by resolveTestTarget():
//   1. TEST_DATABASE_URL, TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY
//      must all be set. Production variables (SUPABASE_URL, SUPABASE_*_KEY)
//      are never used as a fallback.
//   2. None of the TEST_* values may equal the production values.
//   3. Neither TEST_SUPABASE_URL nor TEST_DATABASE_URL may point at the
//      production Supabase project.
//   4. TEST_SUPABASE_URL must be an https://<ref>.supabase.co project URL and,
//      when TEST_DATABASE_URL is a Supabase URL, it must resolve to the same
//      project ref.
//
// assertNotProductionTarget() is called before every destructive operation
// (insert/update/delete/cleanup) in the integration tests.

import fs from "node:fs";

/** Production Supabase project ref. Integration tests must never target it. */
export const PRODUCTION_PROJECT_REF = "ayjcxjuvtsgvtvvufzyt";

const SUPABASE_HOST_PATTERN = /^([a-z0-9]+)\.supabase\.co$/i;
const DB_HOST_PATTERN = /^db\.([a-z0-9]+)\.supabase\.co$/i;
const POOLER_HOST_PATTERN = /(^|\.)pooler\.supabase\.com$/i;

export class TestDatabaseGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TestDatabaseGuardError";
  }
}

export interface TestTarget {
  supabaseUrl: string;
  serviceRoleKey: string;
  databaseUrl: string;
  projectRef: string;
}

type Env = Record<string, string | undefined>;

/** Returns the project ref of an `https://<ref>.supabase.co` URL, or null. */
export function extractSupabaseProjectRef(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const match = parsed.hostname.match(SUPABASE_HOST_PATTERN);
    return match?.[1] ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Returns the Supabase project ref a Postgres URL points at, or null when the
 * URL is not a Supabase URL (e.g. a local throwaway database).
 */
export function extractDatabaseProjectRef(dbUrl: string | undefined): string | null {
  if (!dbUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(dbUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") return null;
  const host = parsed.hostname.toLowerCase();
  const direct = host.match(DB_HOST_PATTERN);
  if (direct?.[1]) return direct[1].toLowerCase();
  // Session/transaction pooler: username is "<role>.<project-ref>".
  if (POOLER_HOST_PATTERN.test(host)) {
    const user = decodeURIComponent(parsed.username || "");
    const match = user.match(/\.([a-z0-9]+)$/i);
    return match?.[1] ? match[1].toLowerCase() : null;
  }
  return null;
}

export function isProductionSupabaseUrl(url: string | undefined): boolean {
  return extractSupabaseProjectRef(url) === PRODUCTION_PROJECT_REF;
}

export function isProductionDatabaseUrl(dbUrl: string | undefined): boolean {
  if (!dbUrl) return false;
  if (extractDatabaseProjectRef(dbUrl) === PRODUCTION_PROJECT_REF) return true;
  try {
    const host = new URL(dbUrl).hostname.toLowerCase();
    return host === `db.${PRODUCTION_PROJECT_REF}.supabase.co` || host.includes(PRODUCTION_PROJECT_REF);
  } catch {
    return false;
  }
}

/** True only when all three TEST_* variables are present. */
export function isTestTargetConfigured(env: Env = process.env): boolean {
  return Boolean(
    env["TEST_DATABASE_URL"]?.trim() &&
      env["TEST_SUPABASE_URL"]?.trim() &&
      env["TEST_SUPABASE_SERVICE_ROLE_KEY"]?.trim(),
  );
}

/**
 * Validates the TEST_* environment and returns the staging target.
 * Throws TestDatabaseGuardError when anything is missing or points at production.
 */
export function resolveTestTarget(env: Env = process.env): TestTarget {
  const databaseUrl = env["TEST_DATABASE_URL"]?.trim();
  const supabaseUrl = env["TEST_SUPABASE_URL"]?.trim();
  const serviceRoleKey = env["TEST_SUPABASE_SERVICE_ROLE_KEY"]?.trim();

  const missing = [
    ...(!databaseUrl ? ["TEST_DATABASE_URL"] : []),
    ...(!supabaseUrl ? ["TEST_SUPABASE_URL"] : []),
    ...(!serviceRoleKey ? ["TEST_SUPABASE_SERVICE_ROLE_KEY"] : []),
  ];
  if (missing.length > 0) {
    throw new TestDatabaseGuardError(
      `Integration test target is not configured (missing: ${missing.join(", ")}). ` +
        "Set TEST_DATABASE_URL, TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY to a separate staging project (see .env.test.example).",
    );
  }
  // Narrow the optional env values to strings after the missing check.
  if (!databaseUrl || !supabaseUrl || !serviceRoleKey) {
    throw new TestDatabaseGuardError("Integration test target is not configured.");
  }

  // Never allow production credentials to be reused as test credentials.
  const productionValues = [
    env["SUPABASE_URL"],
    env["SUPABASE_SERVICE_ROLE_KEY"],
    env["VITE_SUPABASE_URL"],
    env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    env["SUPABASE_PUBLISHABLE_KEY"],
  ].filter((value): value is string => Boolean(value));
  for (const [name, value] of [
    ["TEST_SUPABASE_URL", supabaseUrl],
    ["TEST_SUPABASE_SERVICE_ROLE_KEY", serviceRoleKey],
    ["TEST_DATABASE_URL", databaseUrl],
  ] as const) {
    if (productionValues.includes(value)) {
      throw new TestDatabaseGuardError(
        `Refusing to run integration tests: ${name} must not reuse a production Supabase value.`,
      );
    }
  }

  if (isProductionSupabaseUrl(supabaseUrl)) {
    throw new TestDatabaseGuardError(
      "Refusing to run integration tests: TEST_SUPABASE_URL points at the production Supabase project.",
    );
  }
  if (isProductionDatabaseUrl(databaseUrl)) {
    throw new TestDatabaseGuardError(
      "Refusing to run integration tests: TEST_DATABASE_URL points at the production database.",
    );
  }

  if (!supabaseUrl.startsWith("https://")) {
    throw new TestDatabaseGuardError("TEST_SUPABASE_URL must be an https://<ref>.supabase.co project URL.");
  }
  const supabaseRef = extractSupabaseProjectRef(supabaseUrl);
  if (!supabaseRef) {
    throw new TestDatabaseGuardError(
      "TEST_SUPABASE_URL must be a Supabase project URL of the form https://<project-ref>.supabase.co.",
    );
  }

  if (!databaseUrl.startsWith("postgres://") && !databaseUrl.startsWith("postgresql://")) {
    throw new TestDatabaseGuardError("TEST_DATABASE_URL must be a postgres:// or postgresql:// connection string.");
  }
  const databaseRef = extractDatabaseProjectRef(databaseUrl);
  if (databaseRef && databaseRef !== supabaseRef) {
    throw new TestDatabaseGuardError(
      "TEST_DATABASE_URL and TEST_SUPABASE_URL must point at the same staging project.",
    );
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    databaseUrl,
    projectRef: supabaseRef,
  };
}

/**
 * Refuses destructive test operations unless the target is a verified,
 * non-production staging target. Call before every insert/update/delete.
 */
export function assertNotProductionTarget(
  target: Pick<TestTarget, "supabaseUrl" | "databaseUrl" | "projectRef"> | null | undefined,
  operation: string,
): void {
  if (!target) {
    throw new TestDatabaseGuardError(`Refusing destructive operation "${operation}": no verified test target.`);
  }
  if (
    target.projectRef === PRODUCTION_PROJECT_REF ||
    isProductionSupabaseUrl(target.supabaseUrl) ||
    isProductionDatabaseUrl(target.databaseUrl)
  ) {
    throw new TestDatabaseGuardError(
      `Refusing destructive operation "${operation}" against the production database.`,
    );
  }
}

/**
 * Loads TEST_* variables from an optional `.env.test` file (never `.env`).
 * Existing process.env values win.
 */
export function loadTestEnvFile(filePath: string, env: Env = process.env): void {
  const allowed = new Set(["TEST_DATABASE_URL", "TEST_SUPABASE_URL", "TEST_SUPABASE_SERVICE_ROLE_KEY"]);
  let content: string;
  try {
    if (!fs.existsSync(filePath)) return;
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return;
  }
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const key = match[1];
    const raw = match[2];
    if (!key || raw === undefined || !allowed.has(key) || env[key] !== undefined) continue;
    env[key] = raw.replace(/^["']|["']$/g, "");
  }
}

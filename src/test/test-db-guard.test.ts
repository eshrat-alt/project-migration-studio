import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  assertNotProductionTarget,
  extractDatabaseProjectRef,
  extractSupabaseProjectRef,
  isProductionDatabaseUrl,
  isProductionSupabaseUrl,
  isTestTargetConfigured,
  loadTestEnvFile,
  PRODUCTION_PROJECT_REF,
  resolveTestTarget,
  TestDatabaseGuardError,
} from "./test-db-guard";

const STAGING_REF = "stagingref0000000000aa";
const STAGING_SUPABASE_URL = `https://${STAGING_REF}.supabase.co`;
const STAGING_DB_URL = `postgresql://postgres.${STAGING_REF}:secret@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require`;

const stagingEnv = {
  TEST_DATABASE_URL: STAGING_DB_URL,
  TEST_SUPABASE_URL: STAGING_SUPABASE_URL,
  TEST_SUPABASE_SERVICE_ROLE_KEY: "sb_secret_staging_only",
};

describe("test database guard", () => {
  it("extracts Supabase project refs from API URLs", () => {
    expect(extractSupabaseProjectRef(`https://${PRODUCTION_PROJECT_REF}.supabase.co`)).toBe(PRODUCTION_PROJECT_REF);
    expect(extractSupabaseProjectRef(STAGING_SUPABASE_URL)).toBe(STAGING_REF);
    expect(extractSupabaseProjectRef("https://example.com")).toBeNull();
    expect(extractSupabaseProjectRef("not a url")).toBeNull();
    expect(extractSupabaseProjectRef(undefined)).toBeNull();
  });

  it("extracts project refs from direct and pooler database URLs", () => {
    expect(extractDatabaseProjectRef(`postgresql://postgres:pw@db.${STAGING_REF}.supabase.co:5432/postgres`)).toBe(
      STAGING_REF,
    );
    expect(extractDatabaseProjectRef(STAGING_DB_URL)).toBe(STAGING_REF);
    expect(extractDatabaseProjectRef("postgresql://postgres:postgres@127.0.0.1:55432/alyara_staging")).toBeNull();
    expect(extractDatabaseProjectRef("mysql://user:pw@localhost/db")).toBeNull();
  });

  it("detects production URLs", () => {
    expect(isProductionSupabaseUrl(`https://${PRODUCTION_PROJECT_REF}.supabase.co`)).toBe(true);
    expect(isProductionSupabaseUrl(STAGING_SUPABASE_URL)).toBe(false);
    expect(isProductionDatabaseUrl(`postgresql://postgres:pw@db.${PRODUCTION_PROJECT_REF}.supabase.co:5432/postgres`)).toBe(
      true,
    );
    expect(
      isProductionDatabaseUrl(
        `postgresql://postgres.${PRODUCTION_PROJECT_REF}:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`,
      ),
    ).toBe(true);
    expect(isProductionDatabaseUrl(STAGING_DB_URL)).toBe(false);
    expect(isProductionDatabaseUrl("postgresql://postgres:postgres@127.0.0.1:55432/alyara_staging")).toBe(false);
  });

  it("is not configured when any TEST_* variable is missing", () => {
    expect(isTestTargetConfigured({})).toBe(false);
    expect(isTestTargetConfigured({ TEST_DATABASE_URL: STAGING_DB_URL })).toBe(false);
    expect(isTestTargetConfigured(stagingEnv)).toBe(true);
  });

  it("accepts a valid staging configuration", () => {
    const target = resolveTestTarget(stagingEnv);
    expect(target).toEqual({
      supabaseUrl: STAGING_SUPABASE_URL,
      serviceRoleKey: "sb_secret_staging_only",
      databaseUrl: STAGING_DB_URL,
      projectRef: STAGING_REF,
    });
  });

  it("accepts a staging API URL with a local test database URL", () => {
    const target = resolveTestTarget({
      ...stagingEnv,
      TEST_DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:55432/alyara_staging",
    });
    expect(target.projectRef).toBe(STAGING_REF);
  });

  it("throws when configuration is incomplete", () => {
    expect(() => resolveTestTarget({})).toThrow(TestDatabaseGuardError);
    expect(() => resolveTestTarget({ TEST_SUPABASE_URL: STAGING_SUPABASE_URL })).toThrow(/TEST_DATABASE_URL/);
  });

  it("refuses a production Supabase URL", () => {
    expect(() =>
      resolveTestTarget({
        ...stagingEnv,
        TEST_SUPABASE_URL: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
      }),
    ).toThrow(/production Supabase project/i);
  });

  it("refuses a production database URL (direct and pooler)", () => {
    expect(() =>
      resolveTestTarget({
        ...stagingEnv,
        TEST_DATABASE_URL: `postgresql://postgres:pw@db.${PRODUCTION_PROJECT_REF}.supabase.co:5432/postgres`,
      }),
    ).toThrow(/production database/i);
    expect(() =>
      resolveTestTarget({
        ...stagingEnv,
        TEST_DATABASE_URL: `postgresql://postgres.${PRODUCTION_PROJECT_REF}:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`,
      }),
    ).toThrow(/production database/i);
  });

  it("refuses to reuse production Supabase values as test values", () => {
    const prodUrl = `https://${PRODUCTION_PROJECT_REF}.supabase.co`;
    expect(() =>
      resolveTestTarget({
        ...stagingEnv,
        SUPABASE_URL: STAGING_SUPABASE_URL,
        TEST_SUPABASE_URL: STAGING_SUPABASE_URL,
      }),
    ).toThrow(/must not reuse a production/i);
    expect(() =>
      resolveTestTarget({
        ...stagingEnv,
        SUPABASE_SERVICE_ROLE_KEY: "sb_secret_staging_only",
      }),
    ).toThrow(/must not reuse a production/i);
    // Even a non-production-looking production variable value is rejected.
    expect(() =>
      resolveTestTarget({
        ...stagingEnv,
        VITE_SUPABASE_URL: prodUrl,
        TEST_SUPABASE_URL: prodUrl,
      }),
    ).toThrow(TestDatabaseGuardError);
  });

  it("refuses mismatched API and database project refs", () => {
    expect(() =>
      resolveTestTarget({
        ...stagingEnv,
        TEST_DATABASE_URL: "postgresql://postgres.otherref0000000000bb:pw@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
      }),
    ).toThrow(/same staging project/i);
  });

  it("refuses non-Supabase API URLs and non-postgres database URLs", () => {
    expect(() =>
      resolveTestTarget({ ...stagingEnv, TEST_SUPABASE_URL: "https://example.com" }),
    ).toThrow(/Supabase project URL/i);
    expect(() =>
      resolveTestTarget({ ...stagingEnv, TEST_SUPABASE_URL: "http://staging.supabase.co" }),
    ).toThrow(/https/i);
    expect(() =>
      resolveTestTarget({ ...stagingEnv, TEST_DATABASE_URL: "mysql://user:pw@localhost/db" }),
    ).toThrow(/postgres/i);
  });

  it("assertNotProductionTarget refuses destructive operations on production or unknown targets", () => {
    const staging = resolveTestTarget(stagingEnv);
    expect(() => assertNotProductionTarget(staging, "delete order")).not.toThrow();

    const prodTarget = {
      supabaseUrl: `https://${PRODUCTION_PROJECT_REF}.supabase.co`,
      databaseUrl: STAGING_DB_URL,
      projectRef: PRODUCTION_PROJECT_REF,
    };
    expect(() => assertNotProductionTarget(prodTarget, "delete order")).toThrow(/production database/i);

    const prodDbTarget = {
      supabaseUrl: STAGING_SUPABASE_URL,
      databaseUrl: `postgresql://postgres:pw@db.${PRODUCTION_PROJECT_REF}.supabase.co:5432/postgres`,
      projectRef: STAGING_REF,
    };
    expect(() => assertNotProductionTarget(prodDbTarget, "delete order")).toThrow(/production database/i);

    expect(() => assertNotProductionTarget(null, "delete order")).toThrow(/no verified test target/i);
    expect(() => assertNotProductionTarget(undefined, "delete order")).toThrow(/no verified test target/i);
  });

  it("loadTestEnvFile only loads TEST_* variables and never overrides existing ones", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "alyara-guard-"));
    const file = path.join(dir, ".env.test");
    fs.writeFileSync(
      file,
      [
        "TEST_DATABASE_URL=postgresql://postgres:pw@localhost:5432/test",
        "TEST_SUPABASE_URL=https://staging.supabase.co",
        "TEST_SUPABASE_SERVICE_ROLE_KEY=key",
        "SUPABASE_SERVICE_ROLE_KEY=should-not-load",
        "CLERK_SECRET_KEY=should-not-load",
      ].join("\n"),
    );
    try {
      const env: Record<string, string | undefined> = { TEST_SUPABASE_URL: "https://existing.supabase.co" };
      loadTestEnvFile(file, env);
      expect(env["TEST_DATABASE_URL"]).toBe("postgresql://postgres:pw@localhost:5432/test");
      expect(env["TEST_SUPABASE_SERVICE_ROLE_KEY"]).toBe("key");
      expect(env["TEST_SUPABASE_URL"]).toBe("https://existing.supabase.co");
      expect(env["SUPABASE_SERVICE_ROLE_KEY"]).toBeUndefined();
      expect(env["CLERK_SECRET_KEY"]).toBeUndefined();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

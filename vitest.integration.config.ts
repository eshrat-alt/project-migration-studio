import { defineConfig } from "vitest/config";
import path from "node:path";

// Integration tests only. They run against a dedicated staging Supabase
// project configured through TEST_DATABASE_URL / TEST_SUPABASE_URL /
// TEST_SUPABASE_SERVICE_ROLE_KEY (see .env.test.example). Production
// credentials are never read by these tests; see src/test/test-db-guard.ts.
export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["src/**/*.integration.test.{ts,tsx}"],
    setupFiles: [],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});

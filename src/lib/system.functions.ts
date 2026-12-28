import { createServerFn } from "@tanstack/react-start";
import { requireAdmin } from "./admin-auth";

// Admin-only: real operational metrics from this server instance.
export const adminSystemHealth = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const { getSystemHealth } = await import("./system.server");
    return getSystemHealth();
  });

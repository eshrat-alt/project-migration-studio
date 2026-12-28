import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { redirect } from "@tanstack/react-router";

import type { AdminSession } from "./admin-auth.server";

export type { AdminSession };

// Guards admin data server functions: requires a signed-in Clerk user whose email
// is on the admin allowlist or whose Clerk publicMetadata.role is "admin".
// All admin reads/writes then use the service-role client on the server.
export const requireAdmin = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { resolveAdmin } = await import("./admin-auth.server");
  const session = await resolveAdmin();
  if (!session) throw new Error("Unauthorized");
  if (!session.isAdmin) throw new Error("Forbidden");
  return next({ context: { admin: session } });
});

// Guards read / editorial server functions: admin or editor role.
export const requireStaff = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { resolveAdmin, isStaff } = await import("./admin-auth.server");
  const session = await resolveAdmin();
  if (!session) throw new Error("Unauthorized");
  if (!isStaff(session.role)) throw new Error("Forbidden");
  return next({ context: { admin: session } });
});

// Invalidates public read caches and records an audit entry after any successful admin write.
export const invalidateAdminCache = createMiddleware({ type: "function" }).server(
  async ({ next, context }) => {
    const result = await next();
    const { invalidateCache } = await import("./cache.server");
    invalidateCache("products", "reviews", "orders", "messages", "faqs");

    const { getRequest } = await import("@tanstack/react-start/server");
    const { actionFromRequest } = await import("./activity.server");
    const { logInfo, logError } = await import("./logger.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const actor = (context as unknown as { admin?: { email: string; userId: string } }).admin;
    const action = actionFromRequest(getRequest());
    logInfo("admin_write", { action, actor: actor?.email ?? "unknown" });
    const { error } = await supabaseAdmin.from("admin_activity_log").insert({
      actor_email: actor?.email ?? "unknown",
      actor_user_id: actor?.userId ?? "unknown",
      action,
    });
    if (error) logError("activity_log_insert_failed", { action });
    return result;
  },
);

// Used by the admin layout's beforeLoad. Redirects to the Clerk sign-in page when
// nobody is signed in; otherwise returns the session (including role).
export const getAdminSession = createServerFn({ method: "GET" }).handler(async () => {
  const { resolveAdmin } = await import("./admin-auth.server");
  const session = await resolveAdmin();
  if (!session) throw redirect({ to: "/sign-in/$", params: { _splat: "" } });
  return session;
});

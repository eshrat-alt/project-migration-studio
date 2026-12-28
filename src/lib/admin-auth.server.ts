// Server-only Clerk helpers for the admin area. Imported dynamically from
// admin-auth.ts so no Clerk server code ships to the browser bundle.
import { auth, clerkClient } from "@clerk/tanstack-react-start/server";

export type AdminRole = "admin" | "editor";
export type ResolvedRole = AdminRole | "viewer";

export interface AdminSession {
  userId: string;
  email: string;
  name: string;
  role: ResolvedRole;
  isAdmin: boolean;
}

// Emails allowed to manage the shop. Configured via ADMIN_EMAILS (comma separated).
// Fail closed: no hardcoded fallback email when the env var is missing.
export function adminEmails(): string[] {
  const raw = process.env["ADMIN_EMAILS"];
  if (!raw) return [];
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function parseRole(meta: unknown): AdminRole | null {
  if (typeof meta !== "object" || meta === null) return null;
  const role = (meta as { role?: unknown }).role;
  return role === "admin" || role === "editor" ? role : null;
}

// Resolves the signed-in Clerk user and their shop role.
// Returns null when nobody is signed in; non-privileged users get role: "viewer".
// Roles can only be set in Clerk Dashboard / Backend API, never by the browser.
export async function resolveAdmin(): Promise<AdminSession | null> {
  const { isAuthenticated, userId } = await auth();
  if (!isAuthenticated || !userId) return null;

  const client = clerkClient();
  const user = await client.users.getUser(userId);
  const email =
    user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? "";
  const role: ResolvedRole = adminEmails().includes(email.toLowerCase())
    ? "admin"
    : (parseRole(user.publicMetadata) ?? "viewer");

  return {
    userId,
    email,
    name: user.fullName || email || "Admin",
    role,
    isAdmin: role === "admin",
  };
}

/** True for admin and editor roles. */
export function isStaff(role: ResolvedRole): boolean {
  return role === "admin" || role === "editor";
}

// @vitest-environment node
// Authorization matrix for admin / staff / editor / viewer roles.
// Uses a mocked Clerk server module so no Clerk users, sessions or permissions
// are created or modified. Live Clerk session verification is covered by
// docs/CLERK_ROLE_TEST_PLAN.md.
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  authResult: { isAuthenticated: false, userId: null as string | null },
  user: null as null | {
    primaryEmailAddress?: { emailAddress: string } | null;
    emailAddresses: { emailAddress: string }[];
    fullName?: string | null;
    publicMetadata: Record<string, unknown>;
  },
}));

vi.mock("@clerk/tanstack-react-start/server", () => ({
  auth: async () => state.authResult,
  clerkClient: () => ({
    users: { getUser: async () => state.user },
  }),
}));

import { adminEmails, isStaff, resolveAdmin } from "@/lib/admin-auth.server";

const ALLOWED = "owner@example.com";

function signedIn(
  email: string,
  role: string | null,
  opts: { primary?: boolean; name?: string | null } = {},
) {
  state.authResult = { isAuthenticated: true, userId: "user_test_1" };
  const address = { emailAddress: email };
  state.user = {
    primaryEmailAddress: opts.primary === false ? null : address,
    emailAddresses: opts.primary === false ? [address] : [address],
    fullName: opts.name ?? null,
    publicMetadata: role ? { role } : {},
  };
}

beforeEach(() => {
  process.env["ADMIN_EMAILS"] = ALLOWED;
  state.authResult = { isAuthenticated: false, userId: null };
  state.user = null;
});

describe("adminEmails", () => {
  it("fails closed when ADMIN_EMAILS is unset", () => {
    delete process.env["ADMIN_EMAILS"];
    expect(adminEmails()).toEqual([]);
  });

  it("normalises whitespace and case", () => {
    process.env["ADMIN_EMAILS"] = ` ${ALLOWED.toUpperCase()} , editor@example.com , `;
    expect(adminEmails()).toEqual([ALLOWED, "editor@example.com"]);
  });
});

describe("resolveAdmin role matrix", () => {
  it("returns null when nobody is signed in", async () => {
    expect(await resolveAdmin()).toBeNull();
  });

  it("resolves allowlisted email as admin with write access", async () => {
    signedIn(ALLOWED.toUpperCase(), null, { name: "Owner" });
    const session = await resolveAdmin();
    expect(session).toMatchObject({ email: ALLOWED.toUpperCase(), name: "Owner", role: "admin", isAdmin: true });
    expect(isStaff(session!.role)).toBe(true);
  });

  it("resolves publicMetadata.role=admin as admin", async () => {
    signedIn("other@example.com", "admin");
    const session = await resolveAdmin();
    expect(session?.role).toBe("admin");
    expect(session?.isAdmin).toBe(true);
    expect(isStaff(session!.role)).toBe(true);
  });

  it("resolves editor as staff (read/editorial) but not admin (writes)", async () => {
    signedIn("editor@example.com", "editor");
    const session = await resolveAdmin();
    expect(session?.role).toBe("editor");
    expect(session?.isAdmin).toBe(false);
    expect(isStaff(session!.role)).toBe(true);
  });

  it("resolves non-privileged signed-in user as viewer", async () => {
    signedIn("customer@example.com", null, { primary: false });
    const session = await resolveAdmin();
    expect(session?.role).toBe("viewer");
    expect(session?.isAdmin).toBe(false);
    expect(isStaff(session!.role)).toBe(false);
  });

  it("ignores unknown metadata roles (fail closed to viewer)", async () => {
    signedIn("customer@example.com", "superuser");
    const session = await resolveAdmin();
    expect(session?.role).toBe("viewer");
    expect(isStaff(session!.role)).toBe(false);
  });

  it("still resolves publicMetadata.role=admin when ADMIN_EMAILS is unset", async () => {
    delete process.env["ADMIN_EMAILS"];
    signedIn("other@example.com", "admin");
    expect((await resolveAdmin())?.isAdmin).toBe(true);
  });
});

describe("staff gate semantics", () => {
  it("allows admin and editor, denies viewer", () => {
    expect(isStaff("admin")).toBe(true);
    expect(isStaff("editor")).toBe(true);
    expect(isStaff("viewer")).toBe(false);
  });
});

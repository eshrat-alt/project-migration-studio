import { createFileRoute, Outlet } from "@tanstack/react-router";

import { getAdminSession } from "@/lib/admin-auth";

// Client-only gate: asks the server (Clerk) who is signed in. Unauthenticated
// visitors are redirected to the Clerk sign-in page by getAdminSession.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const admin = await getAdminSession();
    return { admin };
  },
  component: () => <Outlet />,
});
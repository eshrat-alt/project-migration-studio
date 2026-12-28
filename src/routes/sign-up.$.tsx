import { createFileRoute, redirect } from "@tanstack/react-router";

// Admin panel is invite-only — public account creation is disabled.
// Any hit on /sign-up is sent to the sign-in page instead.
export const Route = createFileRoute("/sign-up/$")({
  beforeLoad: () => {
    throw redirect({ to: "/sign-in/$", params: { _splat: "" } });
  },
  head: () => ({
    meta: [
      { title: "Admin sign in | Alyara Perfumes" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

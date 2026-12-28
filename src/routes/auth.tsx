import { createFileRoute, redirect } from "@tanstack/react-router";

// Legacy admin sign-in path. Authentication now lives in Clerk at /sign-in.
export const Route = createFileRoute("/auth")({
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
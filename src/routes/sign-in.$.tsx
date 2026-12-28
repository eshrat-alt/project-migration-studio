import { SignIn } from "@clerk/tanstack-react-start";
import { createFileRoute, Link } from "@tanstack/react-router";

import logo from "@/assets/logo.png";

export const Route = createFileRoute("/sign-in/$")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin sign in | Alyara Perfumes" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-linear-to-b from-accent to-background px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <img src={logo} alt="Alyara Perfumes" width={640} height={618} className="mx-auto h-24 w-auto" />
          <h1 className="mt-4 font-display text-3xl font-medium">Admin sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in to manage the Alyara Perfumes shop.
          </p>
        </div>
        <div className="flex justify-center">
          <SignIn
            forceRedirectUrl="/admin"
            appearance={{
              variables: {
                colorPrimary: "oklch(0.5 0.07 75)",
                colorBackground: "oklch(0.993 0.006 90)",
                fontFamily: "Jost, system-ui, sans-serif",
                borderRadius: "0.125rem",
              },
              elements: {
                // Admin panel is invite-only: no "Don't have an account? Sign up" row,
                // and no generic Clerk "Sign in to My Application" header (we show our own).
                footerAction: { display: "none" },
                header: { display: "none" },
              },
            }}
          />
        </div>
        <p className="mt-6 text-center">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            ← Back to the shop
          </Link>
        </p>
      </div>
    </div>
  );
}
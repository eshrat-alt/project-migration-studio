import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import logo from "@/assets/alyara-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/admin" });
  },
  head: () => ({
    meta: [
      { title: "Admin sign in | Alyara Perfumes" },
      { name: "description", content: "Sign in to manage the Alyara Perfumes shop." },
      { property: "og:title", content: "Admin sign in | Alyara Perfumes" },
      { property: "og:description", content: "Sign in to manage the Alyara Perfumes shop." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" className="!size-[18px]">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}/auth`,
    });
    if (result.redirected) return;
    if (result.error) {
      setError("Sign in didn't work. Please try again.");
      setBusy(false);
      return;
    }
    void navigate({ to: "/admin", replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-linear-to-b from-accent to-background px-5">
      <div className="w-full max-w-sm bg-card p-8 text-center shadow-sm">
        <img src={logo.url} alt="Alyara Perfumes" width={640} height={618} className="mx-auto h-28 w-auto" />
        <h1 className="mt-6 text-3xl font-medium">Admin sign in</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in with the shop owner's Google account to manage products and orders.
        </p>
        <Button
          onClick={signIn}
          disabled={busy}
          className="mt-7 h-11 w-full gap-[10px] border border-[#747775] bg-white px-3 text-sm font-medium text-[#1F1F1F] shadow-none hover:bg-[#f7f7f7]"
        >
          <GoogleLogo />
          Sign in with Google
        </Button>
        {error ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Link to="/" className="mt-6 inline-block text-sm text-muted-foreground hover:text-foreground">
          ← Back to the shop
        </Link>
      </div>
    </div>
  );
}

import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, LogOut, Mail, Package, ShoppingBag, Store } from "lucide-react";

import logo from "@/assets/alyara-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.rpc("has_role", { _user_id: context.user.id, _role: "admin" });
    return { isAdmin: data === true };
  },
  head: () => ({
    meta: [{ title: "Admin | Alyara Perfumes" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminLayout,
});

const tab =
  "inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-1 py-3 text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:border-gold data-[status=active]:text-foreground [&_svg]:size-4";

function AdminLayout() {
  const { isAdmin, user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  };

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center px-5">
        <div className="max-w-md bg-card p-8 text-center">
          <h1 className="text-3xl font-medium">No admin access</h1>
          <p className="mt-3 text-muted-foreground">
            You're signed in as {user.email}, which isn't an admin account for this shop.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="outline" asChild>
              <Link to="/">Back to the shop</Link>
            </Button>
            <Button onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <img src={logo.url} alt="" width={640} height={618} className="h-12 w-auto shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-xl leading-tight font-medium">Admin Panel</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/">
                <Store />
                <span className="hidden sm:inline">View shop</span>
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-6 overflow-x-auto px-5">
          <Link to="/admin" activeOptions={{ exact: true }} className={tab}>
            <LayoutDashboard />
            Overview
          </Link>
          <Link to="/admin/orders" className={tab}>
            <ShoppingBag />
            Orders
          </Link>
          <Link to="/admin/products" className={tab}>
            <Package />
            Products
          </Link>
          <Link to="/admin/messages" className={tab}>
            <Mail />
            Messages
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        <Outlet />
      </main>
    </div>
  );
}

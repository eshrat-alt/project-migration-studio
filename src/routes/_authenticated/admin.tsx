import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { SignOutButton } from "@clerk/tanstack-react-start";
import {
  Activity,
  BarChart3,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Star,
  Store,
  Tags,
  Ticket,
  Users,
} from "lucide-react";
import { useState, type ComponentType } from "react";

import logo from "@/assets/logo.png";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { adminNavCounts } from "@/lib/admin.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [{ title: "Admin | Alyara Perfumes" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminLayout,
});

interface NavEntry {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  exact?: boolean | undefined;
  badge?: number | undefined;
}

function NavList({ entries, onNavigate }: { entries: NavEntry[]; onNavigate?: (() => void) | undefined }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
      {entries.map((e) => (
        <Link
          key={e.to}
          to={e.to}
          activeOptions={e.exact !== undefined ? { exact: e.exact } : {}}
          activeProps={{ "data-status": "active" }}
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/75 transition-colors",
            "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            "data-[status=active]:bg-sidebar-primary data-[status=active]:text-sidebar-primary-foreground",
          )}
        >
          <e.icon className="size-4 shrink-0" />
          <span className="flex-1 truncate">{e.label}</span>
          {e.badge ? (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 text-[11px] font-medium text-primary-foreground">
              {e.badge}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

function SidebarBody({
  entries,
  email,
  onNavigate,
}: {
  entries: NavEntry[];
  email: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-4">
        <img src={logo} alt="" width={640} height={618} className="h-11 w-auto shrink-0" />
        <div className="min-w-0">
          <p className="font-display text-lg leading-tight font-medium">Alyara</p>
          <p className="eyebrow !text-[10px]">Admin Panel</p>
        </div>
      </div>

      <NavList entries={entries} onNavigate={onNavigate} />

      <div className="border-t border-sidebar-border p-3">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <Store className="size-4" />
          Visit store
        </Link>
        <SignOutButton redirectUrl="/sign-in">
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground/75 transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </SignOutButton>
        <p className="mt-2 truncate px-3 text-xs text-muted-foreground" title={email}>
          {email}
        </p>
      </div>
    </div>
  );
}

function AdminLayout() {
  const { admin } = Route.useRouteContext();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: counts } = useQuery({
    queryKey: ["admin", "nav-counts"],
    queryFn: () => adminNavCounts(),
    enabled: admin.isAdmin,
    refetchInterval: 60_000,
  });

  if (admin.role !== "admin" && admin.role !== "editor") {
    return (
      <div className="flex min-h-screen items-center justify-center px-5">
        <div className="max-w-md bg-card p-8 text-center shadow-soft">
          <h1 className="font-display text-3xl font-medium">No admin access</h1>
          <p className="mt-3 text-muted-foreground">
            You're signed in as {admin.email}, which isn't an admin account for this shop.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button variant="outline" asChild>
              <Link to="/">Back to the shop</Link>
            </Button>
            <SignOutButton redirectUrl="/sign-in">
              <Button>Sign out</Button>
            </SignOutButton>
          </div>
        </div>
      </div>
    );
  }

  const entries: NavEntry[] = [
    { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { to: "/admin/orders", label: "Orders", icon: ShoppingBag, badge: counts?.pendingOrders },
    { to: "/admin/products", label: "Products", icon: Package },
    { to: "/admin/categories", label: "Categories", icon: Tags },
    { to: "/admin/customers", label: "Customers", icon: Users },
    { to: "/admin/coupons", label: "Coupons", icon: Ticket },
    { to: "/admin/reviews", label: "Reviews", icon: Star, badge: counts?.pendingReviews },
    { to: "/admin/reports", label: "Reports", icon: BarChart3 },
    { to: "/admin/messages", label: "Messages", icon: Mail, badge: counts?.messages },
    { to: "/admin/settings", label: "Settings", icon: Settings },
    { to: "/admin/activity", label: "Activity", icon: Activity },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-sidebar-border lg:block">
        <SidebarBody entries={entries} email={admin.email} />
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-card px-4 py-3 lg:hidden">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Open menu">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">Admin menu</SheetTitle>
            <SidebarBody entries={entries} email={admin.email} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <img src={logo} alt="" className="h-9 w-auto" />
        <p className="font-display text-lg font-medium">Admin Panel</p>
      </header>

      <main className="px-4 py-6 sm:px-6 lg:ml-64 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
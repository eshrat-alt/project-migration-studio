import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { OrderStatusBadge } from "@/components/order-status-badge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatRs } from "@/lib/site";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

async function loadOverview() {
  const [stats, products, recent] = await Promise.all([
    supabase.rpc("order_stats"),
    supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase
      .from("orders")
      .select("id, order_number, customer_name, total, status, created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(5),
  ]);
  if (stats.error || products.error || recent.error) throw new Error("Could not load the overview");
  const row = stats.data[0];
  return {
    totalOrders: Number(row?.total_orders ?? 0),
    pendingOrders: Number(row?.pending_orders ?? 0),
    revenue: Number(row?.revenue ?? 0),
    activeProducts: products.count ?? 0,
    recent: recent.data,
  };
}

function AdminOverview() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: loadOverview,
  });

  if (isPending) return <p className="text-muted-foreground">Loading...</p>;
  if (isError) return <p className="text-destructive">The overview didn't load. Please refresh.</p>;

  const cards = [
    { label: "Total orders", value: String(data.totalOrders) },
    { label: "Pending orders", value: String(data.pendingOrders) },
    { label: "Sales (excl. cancelled)", value: formatRs(data.revenue) },
    { label: "Products in shop", value: String(data.activeProducts) },
  ];

  return (
    <div>
      <h1 className="text-3xl font-medium">Overview</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="border bg-card p-5">
            <p className="eyebrow">{c.label}</p>
            <p className="mt-3 font-display text-3xl">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 flex items-center justify-between">
        <h2 className="text-2xl font-medium">Latest orders</h2>
        <Button variant="outline" size="sm" asChild>
          <Link to="/admin/orders">View all</Link>
        </Button>
      </div>
      {data.recent.length === 0 ? (
        <p className="mt-4 border bg-card p-6 text-muted-foreground">
          No orders yet. New orders from the shop will appear here.
        </p>
      ) : (
        <ul className="mt-4 divide-y border bg-card">
          {data.recent.map((o) => (
            <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  #{o.order_number} · {o.customer_name}
                </p>
                <p className="text-sm text-muted-foreground">
                  {new Date(o.created_at).toLocaleString()} · {formatRs(o.total)}
                </p>
              </div>
              <OrderStatusBadge status={o.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

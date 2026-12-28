import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format } from "date-fns";
import { AlertTriangle, Banknote, Package, ShoppingBag, TrendingUp, Users } from "lucide-react";
import { type ComponentType, type CSSProperties } from "react";
import { Cell, Pie, PieChart } from "recharts";

import { SalesChart } from "@/components/admin/sales-chart";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/order-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { adminDashboard } from "@/lib/admin.functions";
import { formatRs } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

const PIE_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  delay,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ComponentType<{ className?: string }>;
  delay: number;
}) {
  return (
    <Card className="animate-rise-in overflow-hidden" style={{ "--delay": `${delay}ms` } as CSSProperties}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow">{label}</p>
            <p className="mt-3 font-display text-3xl font-medium tabular-nums">{value}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <TrendingUp className="size-3 text-success" />
              {hint}
            </p>
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-deep">
            <Icon className="size-5" />
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

function TopCategories({ categories }: { categories: { category: string; unitsSold: number; revenue: number }[] }) {
  const total = categories.reduce((s, c) => s + c.revenue, 0);
  const data = categories.map((c) => ({
    ...c,
    label: (c.category[0]?.toUpperCase() ?? "") + c.category.slice(1),
  }));
  return (
    <Card className="animate-rise-in" style={{ "--delay": "200ms" } as CSSProperties}>
      <CardHeader>
        <CardTitle className="font-display text-2xl font-medium">Top Categories</CardTitle>
        <CardDescription>Revenue share by category</CardDescription>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No sales yet.</p>
        ) : (
          <>
            <ChartContainer config={{}} className="mx-auto h-[220px] w-full aspect-auto">
              <PieChart>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      hideLabel
                      formatter={(v, n) => (
                        <div className="flex flex-1 justify-between gap-4 leading-none">
                          <span className="text-muted-foreground capitalize">{n}</span>
                          <span className="font-mono font-medium tabular-nums">{formatRs(Number(v))}</span>
                        </div>
                      )}
                    />
                  }
                />
                <Pie data={data} dataKey="revenue" nameKey="label" innerRadius={62} outerRadius={88} paddingAngle={2} strokeWidth={0}>
                  {data.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
            <ul className="mt-4 space-y-2">
              {data.map((c, i) => (
                <li key={c.category} className="flex items-center gap-2 text-sm">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="flex-1 capitalize">{c.label}</span>
                  <span className="tabular-nums text-muted-foreground">{c.unitsSold} sold</span>
                  <span className="w-24 text-right tabular-nums font-medium">{formatRs(c.revenue)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t pt-3 text-right text-sm font-medium">Total {formatRs(total)}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function AdminOverview() {
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: () => adminDashboard(),
  });

  if (isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl border bg-card" />
        ))}
      </div>
    );
  }
  if (isError || !data) {
    return <p className="text-destructive">The dashboard didn't load. Please refresh.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="animate-rise-in">
        <p className="eyebrow">{format(new Date(), "EEEE, d MMMM yyyy")}</p>
        <h1 className="mt-1 font-display text-4xl font-medium">Welcome back</h1>
        <p className="mt-1 text-muted-foreground">Here's how Alyara Perfumes is doing today.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total orders" value={String(data.totalOrders)} hint={`${data.pendingOrders} pending`} icon={ShoppingBag} delay={0} />
        <StatCard label="Revenue" value={formatRs(data.revenue)} hint="Excludes cancelled" icon={Banknote} delay={60} />
        <StatCard label="Products" value={String(data.activeProducts)} hint={`${data.totalProducts} total`} icon={Package} delay={120} />
        <StatCard label="Customers" value={String(data.totalCustomers)} hint="Unique buyers" icon={Users} delay={180} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="animate-rise-in lg:col-span-2" style={{ "--delay": "120ms" } as CSSProperties}>
          <SalesChart />
        </div>
        <TopCategories categories={data.categories} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="animate-rise-in lg:col-span-2" style={{ "--delay": "260ms" } as CSSProperties}>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="font-display text-2xl font-medium">Recent Orders</CardTitle>
              <CardDescription>Latest activity from the shop</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/admin/orders">View all</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {data.recentOrders.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">No orders yet.</p>
            ) : (
              <ul className="divide-y">
                {data.recentOrders.map((o) => (
                  <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">#{o.order_number} · {o.customer_name}</p>
                      <p className="text-xs text-muted-foreground">{format(new Date(o.created_at), "d MMM, h:mm a")} · {formatRs(o.total)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <PaymentStatusBadge status={o.payment_status} />
                      <OrderStatusBadge status={o.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="animate-rise-in" style={{ "--delay": "320ms" } as CSSProperties}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-display text-2xl font-medium">
                <AlertTriangle className="size-5 text-gold-deep" /> Low Stock
              </CardTitle>
              <CardDescription>{data.lowStockCount} products at or below 5 units</CardDescription>
            </CardHeader>
            <CardContent>
              {data.lowStock.length === 0 ? (
                <p className="text-sm text-muted-foreground">Stock levels are healthy.</p>
              ) : (
                <ul className="space-y-2">
                  {data.lowStock.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate">{p.name}</span>
                      <span className={cn("shrink-0 rounded px-2 py-0.5 text-xs font-medium tabular-nums", (p.stock ?? 0) === 0 ? "bg-destructive/10 text-destructive" : "bg-gold/20 text-gold-deep")}>
                        {p.stock ?? 0} left
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="animate-rise-in" style={{ "--delay": "380ms" } as CSSProperties}>
            <CardHeader>
              <CardTitle className="font-display text-2xl font-medium">Best Sellers</CardTitle>
              <CardDescription>Top products by units sold</CardDescription>
            </CardHeader>
            <CardContent>
              {data.topProducts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No sales yet.</p>
              ) : (
                <ol className="space-y-2">
                  {data.topProducts.map((p, i) => (
                    <li key={p.productId} className="flex items-center gap-3 text-sm">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">{i + 1}</span>
                      <span className="flex-1 truncate">{p.name}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{p.unitsSold} sold</span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
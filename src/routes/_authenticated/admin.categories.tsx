import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Package } from "lucide-react";

import { ErrorNote, LoadingSkeleton, PageHeader } from "@/components/admin/common";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { adminCategoryPerformance, adminListProducts } from "@/lib/admin.functions";
import { CATEGORIES, formatRs } from "@/lib/site";

export const Route = createFileRoute("/_authenticated/admin/categories")({
  component: AdminCategories,
});

function AdminCategories() {
  const perf = useQuery({ queryKey: ["admin", "category-performance"], queryFn: () => adminCategoryPerformance() });
  const products = useQuery({ queryKey: ["admin", "products"], queryFn: () => adminListProducts() });

  if (perf.isPending || products.isPending) return <LoadingSkeleton />;
  if (perf.isError || products.isError) return <ErrorNote />;

  return (
    <div>
      <PageHeader title="Categories" description="Performance and collection size for each category." />
      <div className="grid gap-6 md:grid-cols-3">
        {CATEGORIES.map((c) => {
          const stats = perf.data.find((p) => p.category === c.value);
          const items = products.data.filter((p) => p.category === c.value);
          return (
            <Card key={c.value} className="animate-rise-in">
              <CardHeader>
                <CardTitle className="font-display text-2xl font-medium">{c.label}</CardTitle>
                <CardDescription>{c.text}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-secondary p-3">
                    <p className="font-display text-2xl font-medium tabular-nums">{items.length}</p>
                    <p className="text-xs text-muted-foreground">Products</p>
                  </div>
                  <div className="rounded-lg bg-secondary p-3">
                    <p className="font-display text-2xl font-medium tabular-nums">{stats?.unitsSold ?? 0}</p>
                    <p className="text-xs text-muted-foreground">Units sold</p>
                  </div>
                  <div className="rounded-lg bg-secondary p-3">
                    <p className="font-display text-xl font-medium tabular-nums">{formatRs(stats?.revenue ?? 0)}</p>
                    <p className="text-xs text-muted-foreground">Revenue</p>
                  </div>
                </div>
                <ul className="mt-4 space-y-1.5">
                  {items.slice(0, 6).map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-sm">
                      <Package className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate">{p.name}</span>
                      <span className="tabular-nums text-muted-foreground">{formatRs(p.price)}</span>
                    </li>
                  ))}
                  {items.length === 0 ? <li className="text-sm text-muted-foreground">No products in this category.</li> : null}
                </ul>
                <Link to="/admin/products" className="mt-4 inline-block text-sm text-gold-deep underline underline-offset-2">
                  Manage products →
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
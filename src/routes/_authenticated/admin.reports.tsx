import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { Download } from "lucide-react";

import { SalesChart, useSalesSeries } from "@/components/admin/sales-chart";
import { Empty, ErrorNote, LoadingSkeleton, PageHeader } from "@/components/admin/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminCategoryPerformance, adminListCustomers, adminTopProducts } from "@/lib/admin.functions";
import { downloadCsv } from "@/lib/csv";
import { formatRs } from "@/lib/site";

export const Route = createFileRoute("/_authenticated/admin/reports")({
  component: AdminReports,
});

function SalesExport() {
  const { series } = useSalesSeries("month", "", "");
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() =>
        downloadCsv(
          "alyara-sales-monthly.csv",
          ["Month", "Orders", "Revenue (Rs.)"],
          series.map((p) => [p.fullLabel, p.orders, p.revenue]),
        )
      }
    >
      <Download /> Sales CSV
    </Button>
  );
}

function AdminReports() {
  const top = useQuery({ queryKey: ["admin", "reports", "top"], queryFn: () => adminTopProducts({ data: { limit: 20 } }) });
  const cats = useQuery({ queryKey: ["admin", "reports", "cats"], queryFn: () => adminCategoryPerformance() });
  const customers = useQuery({ queryKey: ["admin", "reports", "customers"], queryFn: () => adminListCustomers({ data: { search: "" } }) });

  return (
    <div>
      <PageHeader title="Reports" description="Sales, best sellers, categories and customers. Export any table as CSV (opens in Excel).">
        <SalesExport />
      </PageHeader>

      <div className="space-y-6">
        <SalesChart title="Sales Report" />

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="font-display text-2xl font-medium">Best Sellers</CardTitle>
                <CardDescription>Top 20 products by units sold</CardDescription>
              </div>
              {top.data && top.data.length > 0 ? (
                <Button variant="outline" size="sm" onClick={() => downloadCsv("alyara-best-sellers.csv", ["Product", "Units sold", "Revenue (Rs.)"], top.data.map((p) => [p.name, p.unitsSold, p.revenue]))}>
                  <Download /> CSV
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {top.isPending ? <LoadingSkeleton /> : top.isError ? <ErrorNote /> : top.data.length === 0 ? <Empty message="No sales yet." /> : (
                <Table>
                  <TableHeader><TableRow><TableHead>#</TableHead><TableHead>Product</TableHead><TableHead className="text-right">Sold</TableHead><TableHead className="text-right">Revenue</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {top.data.map((p, i) => (
                      <TableRow key={p.productId}>
                        <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.unitsSold}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatRs(p.revenue)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="font-display text-2xl font-medium">Category Performance</CardTitle>
                <CardDescription>Units and revenue by category</CardDescription>
              </div>
              {cats.data && cats.data.length > 0 ? (
                <Button variant="outline" size="sm" onClick={() => downloadCsv("alyara-categories.csv", ["Category", "Units sold", "Revenue (Rs.)"], cats.data.map((c) => [c.category, c.unitsSold, c.revenue]))}>
                  <Download /> CSV
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {cats.isPending ? <LoadingSkeleton /> : cats.isError ? <ErrorNote /> : cats.data.length === 0 ? <Empty message="No sales yet." /> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Category</TableHead><TableHead className="text-right">Sold</TableHead><TableHead className="text-right">Revenue</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {cats.data.map((c) => (
                      <TableRow key={c.category}>
                        <TableCell className="font-medium capitalize">{c.category}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.unitsSold}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatRs(c.revenue)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="font-display text-2xl font-medium">Customer Report</CardTitle>
              <CardDescription>Buyers ranked by lifetime spend</CardDescription>
            </div>
            {customers.data && customers.data.length > 0 ? (
              <Button variant="outline" size="sm" onClick={() => downloadCsv("alyara-customers.csv", ["Name", "Phone", "Address", "Orders", "Spent (Rs.)", "Last order"], customers.data.map((c) => [c.name, c.phone, c.address, c.orderCount, c.totalSpent, format(new Date(c.lastOrderAt), "yyyy-MM-dd")]))}>
                <Download /> CSV
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {customers.isPending ? <LoadingSkeleton /> : customers.isError ? <ErrorNote /> : customers.data.length === 0 ? <Empty message="No customers yet." /> : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead>Phone</TableHead><TableHead className="text-right">Orders</TableHead><TableHead className="text-right">Spent</TableHead><TableHead>Last order</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {customers.data.slice(0, 50).map((c) => (
                      <TableRow key={c.phoneKey}>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell className="tabular-nums">{c.phone}</TableCell>
                        <TableCell className="text-right tabular-nums">{c.orderCount}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatRs(c.totalSpent)}</TableCell>
                        <TableCell className="text-muted-foreground">{format(new Date(c.lastOrderAt), "d MMM yyyy")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
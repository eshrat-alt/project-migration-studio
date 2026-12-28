import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { adminSalesReport } from "@/lib/admin.functions";
import { formatRs } from "@/lib/site";
import { cn } from "@/lib/utils";

export type Bucket = "day" | "week" | "month" | "year";

const salesConfig = {
  revenue: { label: "Revenue", color: "var(--chart-1)" },
  orders: { label: "Orders", color: "var(--chart-3)" },
} satisfies ChartConfig;

export function rangeFor(bucket: Bucket, customFrom: string, customTo: string) {
  const now = new Date();
  const to = customTo ? new Date(`${customTo}T23:59:59.999Z`) : now;
  let from: Date;
  if (customFrom) from = new Date(`${customFrom}T00:00:00Z`);
  else {
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const d = now.getUTCDate();
    if (bucket === "day") from = new Date(Date.UTC(y, m, d - 29));
    else if (bucket === "week") from = new Date(Date.UTC(y, m, d - ((now.getUTCDay() + 6) % 7) - 77));
    else if (bucket === "month") from = new Date(Date.UTC(y, m - 11, 1));
    else from = new Date(Date.UTC(y - 4, 0, 1));
  }
  return { from, to };
}

function startOfBucket(date: Date, bucket: Bucket): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const d = date.getUTCDate();
  if (bucket === "day") return new Date(Date.UTC(y, m, d));
  if (bucket === "week") return new Date(Date.UTC(y, m, d - ((date.getUTCDay() + 6) % 7)));
  if (bucket === "month") return new Date(Date.UTC(y, m, 1));
  return new Date(Date.UTC(y, 0, 1));
}

function advance(date: Date, bucket: Bucket) {
  if (bucket === "day") date.setUTCDate(date.getUTCDate() + 1);
  else if (bucket === "week") date.setUTCDate(date.getUTCDate() + 7);
  else if (bucket === "month") date.setUTCMonth(date.getUTCMonth() + 1);
  else date.setUTCFullYear(date.getUTCFullYear() + 1);
}

function bucketLabel(date: Date, bucket: Bucket): string {
  if (bucket === "day" || bucket === "week") return format(date, "d MMM");
  if (bucket === "month") return format(date, "MMM yy");
  return format(date, "yyyy");
}

function compactRs(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

export interface SalesPoint {
  label: string;
  fullLabel: string;
  revenue: number;
  orders: number;
}

export function useSalesSeries(bucket: Bucket, customFrom: string, customTo: string) {
  const { from, to } = useMemo(() => rangeFor(bucket, customFrom, customTo), [bucket, customFrom, customTo]);
  const { data, isPending } = useQuery({
    queryKey: ["admin", "sales", bucket, from.toISOString(), to.toISOString()],
    queryFn: () => adminSalesReport({ data: { from: from.toISOString(), to: to.toISOString(), bucket } }),
    placeholderData: (prev) => prev,
  });
  const series = useMemo<SalesPoint[]>(() => {
    const map = new Map<number, { orders: number; revenue: number }>();
    for (const r of data ?? []) map.set(new Date(r.bucket).getTime(), { orders: r.orders, revenue: r.revenue });
    const out: SalesPoint[] = [];
    const cur = startOfBucket(from, bucket);
    let guard = 0;
    while (cur <= to && guard < 400) {
      const point = map.get(cur.getTime()) ?? { orders: 0, revenue: 0 };
      out.push({
        label: bucketLabel(cur, bucket),
        fullLabel: format(cur, bucket === "day" ? "EEE, d MMM yyyy" : bucket === "year" ? "yyyy" : "d MMM yyyy"),
        revenue: point.revenue,
        orders: point.orders,
      });
      advance(cur, bucket);
      guard++;
    }
    return out;
  }, [data, from, to, bucket]);
  return { series, isPending, from, to };
}

export function SalesChart({ title = "Sales Overview" }: { title?: string }) {
  const [bucket, setBucket] = useState<Bucket>("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const { series, isPending } = useSalesSeries(bucket, customFrom, customTo);
  const totals = useMemo(
    () => series.reduce((a, p) => ({ revenue: a.revenue + p.revenue, orders: a.orders + p.orders }), { revenue: 0, orders: 0 }),
    [series],
  );
  const buckets: { value: Bucket; label: string }[] = [
    { value: "day", label: "Day" },
    { value: "week", label: "Week" },
    { value: "month", label: "Month" },
    { value: "year", label: "Year" },
  ];

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="font-display text-2xl font-medium">{title}</CardTitle>
          <CardDescription>{formatRs(totals.revenue)} · {totals.orders} orders in range</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-md border bg-background p-1">
          {buckets.map((b) => (
            <button key={b.value} type="button" onClick={() => setBucket(b.value)}
              className={cn("rounded px-3 py-1 text-sm transition-colors", bucket === b.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {b.label}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs text-muted-foreground">
            From
            <Input type="date" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} className="h-9 w-40" />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            To
            <Input type="date" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} className="h-9 w-40" />
          </label>
          {customFrom || customTo ? (
            <Button variant="ghost" size="sm" onClick={() => { setCustomFrom(""); setCustomTo(""); }}>Clear range</Button>
          ) : null}
        </div>
        <ChartContainer config={salesConfig} className="h-[300px] w-full aspect-auto">
          <ComposedChart data={series} margin={{ left: 4, right: 4, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
            <YAxis yAxisId="revenue" tickLine={false} axisLine={false} width={44} tickFormatter={compactRs} />
            <YAxis yAxisId="orders" orientation="right" tickLine={false} axisLine={false} width={32} allowDecimals={false} />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  labelKey="fullLabel"
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullLabel ?? ""}
                  formatter={(value, name) => (
                    <div className="flex flex-1 justify-between gap-4 leading-none">
                      <span className="text-muted-foreground">{name === "revenue" ? "Revenue" : "Orders"}</span>
                      <span className="font-mono font-medium tabular-nums text-foreground">
                        {name === "revenue" ? formatRs(Number(value)) : Number(value).toLocaleString()}
                      </span>
                    </div>
                  )}
                />
              }
            />
            <Bar yAxisId="revenue" dataKey="revenue" fill="var(--color-revenue)" radius={[3, 3, 0, 0]} maxBarSize={26} />
            <Line yAxisId="orders" dataKey="orders" type="monotone" stroke="var(--color-orders)" strokeWidth={2} dot={false} />
            <ChartLegend content={<ChartLegendContent />} />
          </ComposedChart>
        </ChartContainer>
        {isPending ? <p className="mt-2 text-xs text-muted-foreground">Updating…</p> : null}
      </CardContent>
    </Card>
  );
}
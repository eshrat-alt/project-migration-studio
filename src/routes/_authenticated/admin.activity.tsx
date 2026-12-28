import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { Activity, HeartPulse } from "lucide-react";

import { Empty, ErrorNote, LoadingSkeleton, PageHeader } from "@/components/admin/common";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminActivityLog } from "@/lib/admin.functions";
import { adminSystemHealth } from "@/lib/system.functions";

export const Route = createFileRoute("/_authenticated/admin/activity")({
  component: AdminActivity,
});

function AdminActivity() {
  const health = useQuery({
    queryKey: ["admin", "system-health"],
    queryFn: () => adminSystemHealth(),
    refetchInterval: 60_000,
  });
  const activity = useQuery({
    queryKey: ["admin", "activity"],
    queryFn: () => adminActivityLog({ data: { limit: 50 } }),
  });

  return (
    <div>
      <PageHeader title="Activity & Health" description="Admin audit trail and live server diagnostics." />

      <section className="mt-6 rounded-xl border bg-card p-5">
        <h2 className="flex items-center gap-2 font-display text-xl font-medium">
          <HeartPulse className="size-5 text-gold-deep" /> System health
        </h2>
        {health.isPending ? (
          <LoadingSkeleton />
        ) : health.isError ? (
          <ErrorNote message="Health data didn't load." />
        ) : (
          <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Status" value={health.data.status === "ok" ? "Healthy" : "Degraded"} />
            <Stat label="Database ping" value={`${health.data.dbPingMs} ms`} />
            <Stat label="Latency P50 / P95" value={`${health.data.latency.p50} / ${health.data.latency.p95} ms`} />
            <Stat label="Latency P99" value={`${health.data.latency.p99} ms`} />
            <Stat label="Requests sampled" value={String(health.data.latency.count)} />
            <Stat label="Cache entries" value={String(health.data.cache.entries)} />
            <Stat label="Uptime" value={`${Math.floor(health.data.uptimeSeconds / 60)} min`} />
            <Stat label="Checked at" value={format(new Date(health.data.timestamp), "h:mm:ss a")} />
          </dl>
        )}
        <p className="mt-4 text-xs text-muted-foreground">
          Metrics reflect this server instance only. For multi-instance deployments, use a shared metrics backend.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 font-display text-xl font-medium">
          <Activity className="size-5 text-gold-deep" /> Recent admin actions
        </h2>
        <div className="mt-4">
          {activity.isPending ? (
            <LoadingSkeleton />
          ) : activity.isError ? (
            <ErrorNote message="Activity log didn't load." />
          ) : activity.data.length === 0 ? (
            <Empty message="No admin actions recorded yet." />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activity.data.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="text-muted-foreground">
                        {format(new Date(row.created_at), "d MMM yyyy, h:mm a")}
                      </TableCell>
                      <TableCell className="font-medium">{row.actor_email}</TableCell>
                      <TableCell className="font-mono text-xs">{row.action}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l-2 border-gold/50 pl-3">
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 font-display text-xl font-medium tabular-nums">{value}</dd>
    </div>
  );
}

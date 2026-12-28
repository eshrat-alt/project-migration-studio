import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Empty, ErrorNote, LoadingSkeleton, PageHeader } from "@/components/admin/common";
import { TablePagination } from "@/components/admin/table-pagination";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  adminListCustomersPage,
  adminListProfilesPage,
  adminSetProfileBlocked,
} from "@/lib/admin.functions";
import { optimisticPageUpdate } from "@/lib/optimistic";
import { pageBounds } from "@/lib/pagination";
import { formatRs } from "@/lib/site";

export const Route = createFileRoute("/_authenticated/admin/customers")({
  component: AdminCustomers,
});

function AdminCustomers() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const debouncedSearch = useDebouncedValue(search);
  const buyers = useQuery({
    queryKey: ["admin", "customers", "page", page, pageSize, debouncedSearch],
    queryFn: () =>
      adminListCustomersPage({ data: { search: debouncedSearch, ...pageBounds(page, pageSize) } }),
    placeholderData: (prev) => prev,
  });

  return (
    <div>
      <PageHeader title="Customers" description="People who bought from the shop, and registered accounts." />
      <Tabs defaultValue="buyers">
        <TabsList>
          <TabsTrigger value="buyers">Buyers</TabsTrigger>
          <TabsTrigger value="accounts">Accounts</TabsTrigger>
        </TabsList>

        <TabsContent value="buyers" className="mt-5">
          <div className="relative mb-4 max-w-sm">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or phone"
              aria-label="Search customers"
              className="pl-8"
            />
          </div>
          {buyers.isPending ? (
            <LoadingSkeleton />
          ) : buyers.isError ? (
            <ErrorNote />
          ) : buyers.data.items.length === 0 ? (
            <Empty message={debouncedSearch ? "No buyers match that search." : "No customers yet. Buyers appear here after their first order."} />
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Spent</TableHead>
                    <TableHead>Last order</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {buyers.data.items.map((c) => (
                    <TableRow key={c.phoneKey}>
                      <TableCell>
                        <p className="font-medium">{c.name}</p>
                        <p className="max-w-xs truncate text-xs text-muted-foreground">{c.address}</p>
                      </TableCell>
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
          {buyers.data && buyers.data.count > 0 ? (
            <TablePagination
              page={page}
              pageSize={pageSize}
              total={buyers.data.count}
              onPageChange={setPage}
              onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="accounts" className="mt-5">
          <AccountsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AccountsTab() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "profiles", "page", page, pageSize],
    queryFn: () => adminListProfilesPage({ data: pageBounds(page, pageSize) }),
  });
  const block = useMutation({
    mutationFn: (v: { id: string; is_blocked: boolean }) => adminSetProfileBlocked({ data: v }),
    onMutate: (v) =>
      optimisticPageUpdate<{ id: string; is_blocked: boolean }>(
        queryClient,
        ["admin", "profiles", "page"],
        v.id,
        { is_blocked: v.is_blocked },
      ),
    onError: (_err, _v, rollback) => {
      rollback?.();
      toast.error("The account couldn't be updated");
    },
    onSettled: () => {
      toast.success("Account updated");
      void queryClient.invalidateQueries({ queryKey: ["admin", "profiles"] });
    },
  });

  if (isPending) return <LoadingSkeleton />;
  if (isError) return <ErrorNote />;
  if (data.items.length === 0) return <Empty message="No registered accounts yet." />;

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="text-right">Blocked</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.email}</TableCell>
                <TableCell>{p.full_name || "—"}</TableCell>
                <TableCell className="text-muted-foreground">{format(new Date(p.created_at), "d MMM yyyy")}</TableCell>
                <TableCell className="text-right">
                  <Switch checked={p.is_blocked} aria-label={`Block ${p.email}`} onCheckedChange={(c) => block.mutate({ id: p.id, is_blocked: c })} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination
        page={page}
        pageSize={pageSize}
        total={data.count}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
      />
    </div>
  );
}

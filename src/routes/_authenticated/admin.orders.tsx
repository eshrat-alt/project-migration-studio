import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { OrderStatusBadge } from "@/components/order-status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { isOrderStatus, ORDER_STATUSES, type OrderStatus } from "@/lib/order-rules";
import { formatRs } from "@/lib/site";

const PAGE = 20;

export const Route = createFileRoute("/_authenticated/admin/orders")({
  validateSearch: (s: Record<string, unknown>): { status?: string } => {
    const status = s["status"];
    return typeof status === "string" && status ? { status } : {};
  },
  component: AdminOrders,
});

async function loadOrders(status: OrderStatus | "all", limit: number) {
  let query = supabase
    .from("orders")
    .select(
      "id, order_number, customer_name, customer_phone, customer_address, total, status, payment_method, created_at, order_items(id, product_name, unit_price, quantity)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range(0, limit - 1);
  if (status !== "all") query = query.eq("status", status);
  const { data, error, count } = await query;
  if (error) throw new Error("Could not load orders");
  return { orders: data, count: count ?? data.length };
}

function AdminOrders() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const status = isOrderStatus(search.status) ? search.status : "all";
  const [limit, setLimit] = useState(PAGE);

  const { data, isPending, isError, isFetching } = useQuery({
    queryKey: ["admin", "orders", status, limit],
    queryFn: () => loadOrders(status, limit),
    placeholderData: (prev) => prev,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const updateStatus = useMutation({
    mutationFn: async (v: { id: string; status: OrderStatus }) => {
      const { error } = await supabase.from("orders").update({ status: v.status }).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Order updated");
      void refresh();
    },
    onError: () => toast.error("The order couldn't be updated"),
  });

  const deleteOrder = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("orders").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Order deleted");
      void refresh();
    },
    onError: () => toast.error("The order couldn't be deleted"),
  });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-medium">Orders</h1>
        <Select
          value={status}
          onValueChange={(value) => {
            setLimit(PAGE);
            void navigate({ to: ".", search: value === "all" ? {} : { status: value }, replace: true });
          }}
        >
          <SelectTrigger className="w-44 bg-card" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All orders</SelectItem>
            {ORDER_STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isPending ? (
        <p className="mt-6 text-muted-foreground">Loading...</p>
      ) : isError ? (
        <p className="mt-6 text-destructive">Orders didn't load. Please refresh.</p>
      ) : data.orders.length === 0 ? (
        <p className="mt-6 border bg-card p-6 text-muted-foreground">No orders here yet.</p>
      ) : (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            Showing {data.orders.length} of {data.count}
          </p>
          <ul className="mt-3 space-y-4">
            {data.orders.map((o) => (
              <li key={o.id} className="border bg-card p-5" data-testid="order-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="text-2xl font-medium">Order #{o.order_number}</h2>
                      <OrderStatusBadge status={o.status} />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {new Date(o.created_at).toLocaleString()} · {o.payment_method}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      value={o.status}
                      onValueChange={(value) => {
                        if (isOrderStatus(value)) updateStatus.mutate({ id: o.id, status: value });
                      }}
                    >
                      <SelectTrigger className="w-36" aria-label={`Status of order ${o.order_number}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ORDER_STATUSES.map((s) => (
                          <SelectItem key={s} value={s} className="capitalize">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Delete order ${o.order_number}`}>
                          <Trash2 />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete order #{o.order_number}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This removes the order permanently. It can't be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep order</AlertDialogCancel>
                          <AlertDialogAction onClick={() => deleteOrder.mutate(o.id)}>
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>

                <div className="mt-4 grid gap-5 md:grid-cols-2">
                  <dl className="space-y-1 text-sm">
                    <div>
                      <dt className="eyebrow">Customer</dt>
                      <dd className="mt-1 font-medium">{o.customer_name}</dd>
                    </div>
                    <dd>
                      <a href={`tel:${o.customer_phone}`} className="underline underline-offset-2">
                        {o.customer_phone}
                      </a>
                    </dd>
                    <dd className="whitespace-pre-line text-muted-foreground">{o.customer_address}</dd>
                  </dl>
                  <div className="text-sm">
                    <p className="eyebrow">Items</p>
                    <ul className="mt-1 divide-y">
                      {o.order_items.map((i) => (
                        <li key={i.id} className="flex justify-between gap-3 py-1.5">
                          <span className="min-w-0 truncate">
                            {i.quantity} × {i.product_name}
                          </span>
                          <span className="shrink-0 tabular-nums">{formatRs(i.unit_price * i.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 flex justify-between border-t border-foreground/20 pt-2 font-medium">
                      <span>Total</span>
                      <span className="tabular-nums">{formatRs(o.total)}</span>
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {data.orders.length < data.count ? (
            <div className="mt-6 text-center">
              <Button variant="outline" disabled={isFetching} onClick={() => setLimit((l) => l + PAGE)}>
                {isFetching ? "Loading..." : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

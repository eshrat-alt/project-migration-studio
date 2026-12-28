import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { Eye, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete, Empty, ErrorNote, LoadingSkeleton, PageHeader } from "@/components/admin/common";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/order-status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  adminDeleteOrder,
  adminListOrders,
  adminOrderDetail,
  adminUpdateOrderStatus,
  adminUpdatePaymentStatus,
} from "@/lib/admin.functions";
import {
  isOrderStatus,
  isPaymentStatus,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUSES,
} from "@/lib/order-rules";
import { formatRs } from "@/lib/site";

const PAGE = 20;

export const Route = createFileRoute("/_authenticated/admin/orders")({
  component: AdminOrders,
});

function AdminOrders() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [detailId, setDetailId] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const { data, isPending, isError, isFetching } = useQuery({
    queryKey: ["admin", "orders", status, debouncedSearch, from, to, limit],
    queryFn: () =>
      adminListOrders({
        data: {
          status,
          search: debouncedSearch,
          from: from ? `${from}T00:00:00Z` : null,
          to: to ? `${to}T23:59:59Z` : null,
          limit,
          offset: 0,
        },
      }),
    placeholderData: (prev) => prev,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const updateStatus = useMutation({
    mutationFn: (v: { id: string; status: string }) =>
      adminUpdateOrderStatus({ data: { id: v.id, status: v.status as never } }),
    onSuccess: () => {
      toast.success("Order updated");
      void refresh();
    },
    onError: () => toast.error("The order couldn't be updated"),
  });

  const updatePayment = useMutation({
    mutationFn: (v: { id: string; payment_status: string }) =>
      adminUpdatePaymentStatus({ data: { id: v.id, payment_status: v.payment_status as never } }),
    onSuccess: () => {
      toast.success("Payment status updated");
      void refresh();
    },
    onError: () => toast.error("The payment status couldn't be updated"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminDeleteOrder({ data: { id } }),
    onSuccess: () => {
      toast.success("Order deleted");
      void refresh();
    },
    onError: () => toast.error("The order couldn't be deleted"),
  });

  return (
    <div>
      <PageHeader title="Orders" description="Manage Cash-on-Delivery orders and their delivery status." />

      <div className="mb-5 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Search
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} placeholder="Name, phone or #order" className="pl-8" />
          </div>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Status
          <Select value={status} onValueChange={(v) => { setStatus(v); setLimit(PAGE); }}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {ORDER_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{ORDER_STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          From
          <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setLimit(PAGE); }} />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          To
          <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setLimit(PAGE); }} />
        </label>
      </div>

      {isPending ? (
        <LoadingSkeleton />
      ) : isError ? (
        <ErrorNote message="Orders didn't load. Please refresh." />
      ) : data.orders.length === 0 ? (
        <Empty message="No orders match these filters." />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted-foreground">Showing {data.orders.length} of {data.count}</p>
          <ul className="space-y-4">
            {data.orders.map((o) => (
              <li key={o.id} className="rounded-xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="font-display text-2xl font-medium">Order #{o.order_number}</h2>
                      <OrderStatusBadge status={o.status} />
                      <PaymentStatusBadge status={o.payment_status} />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {format(new Date(o.created_at), "d MMM yyyy, h:mm a")} · {o.payment_method}
                      {o.coupon_code ? ` · coupon ${o.coupon_code}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select value={o.status} onValueChange={(v) => isOrderStatus(v) && updateStatus.mutate({ id: o.id, status: v })}>
                      <SelectTrigger className="w-44" aria-label="Delivery status"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {ORDER_STATUSES.map((s) => <SelectItem key={s} value={s}>{ORDER_STATUS_LABELS[s]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Select value={o.payment_status} onValueChange={(v) => isPaymentStatus(v) && updatePayment.mutate({ id: o.id, payment_status: v })}>
                      <SelectTrigger className="w-32" aria-label="Payment status"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PAYMENT_STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button variant="outline" size="icon" aria-label="View order" onClick={() => setDetailId(o.id)}>
                      <Eye />
                    </Button>
                    <ConfirmDelete
                      trigger={<Button variant="ghost" size="icon" aria-label="Delete order"><Trash2 /></Button>}
                      title={`Delete order #${o.order_number}?`}
                      description="This removes the order permanently. It can't be undone."
                      onConfirm={() => remove.mutate(o.id)}
                      pending={remove.isPending}
                    />
                  </div>
                </div>

                <div className="mt-4 grid gap-5 md:grid-cols-2">
                  <dl className="space-y-1 text-sm">
                    <dt className="eyebrow">Customer</dt>
                    <dd className="mt-1 font-medium">{o.customer_name}</dd>
                    <dd><a href={`tel:${o.customer_phone}`} className="underline underline-offset-2">{o.customer_phone}</a></dd>
                    <dd className="whitespace-pre-line text-muted-foreground">{o.customer_address}</dd>
                  </dl>
                  <div className="text-sm">
                    <p className="eyebrow">Items</p>
                    <ul className="mt-1 divide-y">
                      {o.order_items.map((i) => (
                        <li key={i.id} className="flex justify-between gap-3 py-1.5">
                          <span className="min-w-0 truncate">{i.quantity} × {i.product_name}</span>
                          <span className="shrink-0 tabular-nums">{formatRs(i.unit_price * i.quantity)}</span>
                        </li>
                      ))}
                    </ul>
                    {o.discount > 0 ? (
                      <p className="mt-2 flex justify-between text-muted-foreground"><span>Discount</span><span className="tabular-nums">− {formatRs(o.discount)}</span></p>
                    ) : null}
                    <p className="mt-2 flex justify-between border-t border-foreground/20 pt-2 font-medium">
                      <span>Total</span><span className="tabular-nums">{formatRs(o.total)}</span>
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {data.orders.length < data.count ? (
            <div className="mt-6 text-center">
              <Button variant="outline" disabled={isFetching} onClick={() => setLimit((l) => l + PAGE)}>
                {isFetching ? "Loading…" : "Load more"}
              </Button>
            </div>
          ) : null}
        </>
      )}

      <OrderDetailDialog id={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

function OrderDetailDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, isPending } = useQuery({
    queryKey: ["admin", "order-detail", id],
    queryFn: () => adminOrderDetail({ data: { id: id as string } }),
    enabled: !!id,
  });

  return (
    <Dialog open={!!id} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">
            Order {data ? `#${data.order.order_number}` : ""}
          </DialogTitle>
          <DialogDescription>Full order details and status history.</DialogDescription>
        </DialogHeader>
        {isPending || !data ? (
          <LoadingSkeleton />
        ) : (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap gap-2">
              <OrderStatusBadge status={data.order.status} />
              <PaymentStatusBadge status={data.order.payment_status} />
            </div>
            <dl className="grid gap-1">
              <dt className="eyebrow">Customer</dt>
              <dd className="font-medium">{data.order.customer_name}</dd>
              <dd>{data.order.customer_phone}</dd>
              <dd className="whitespace-pre-line text-muted-foreground">{data.order.customer_address}</dd>
            </dl>
            <div>
              <p className="eyebrow mb-1">Items</p>
              <ul className="divide-y">
                {data.order.order_items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-3 py-1.5">
                    <span>{i.quantity} × {i.product_name}</span>
                    <span className="tabular-nums">{formatRs(i.unit_price * i.quantity)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex justify-between border-t pt-2 font-medium"><span>Total</span><span className="tabular-nums">{formatRs(data.order.total)}</span></p>
            </div>
            <div>
              <p className="eyebrow mb-2">Status history</p>
              {data.history.length === 0 ? (
                <p className="text-muted-foreground">No history recorded.</p>
              ) : (
                <ol className="space-y-2 border-l pl-4">
                  {data.history.map((h) => (
                    <li key={h.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-gold" />
                      <p className="font-medium capitalize">{h.status.replace(/_/g, " ")}</p>
                      <p className="text-xs text-muted-foreground">{format(new Date(h.created_at), "d MMM yyyy, h:mm a")}{h.note ? ` · ${h.note}` : ""}</p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
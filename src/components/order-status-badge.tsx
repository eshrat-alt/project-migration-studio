import { cn } from "@/lib/utils";

const styles: Record<string, string> = {
  pending: "bg-accent text-accent-foreground",
  confirmed: "bg-secondary text-secondary-foreground",
  processing: "bg-gold/15 text-gold-deep",
  shipped: "bg-gold/25 text-foreground",
  out_for_delivery: "bg-gold/35 text-foreground",
  delivered: "bg-success/15 text-success",
  cancelled: "bg-destructive/10 text-destructive",
};

const labels: Record<string, string> = {
  out_for_delivery: "Out for delivery",
};

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-block px-2.5 py-1 text-xs font-medium tracking-wide capitalize",
        styles[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {labels[status] ?? status}
    </span>
  );
}

const paymentStyles: Record<string, string> = {
  unpaid: "bg-accent text-accent-foreground",
  paid: "bg-success/15 text-success",
  refunded: "bg-destructive/10 text-destructive",
};

export function PaymentStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-block px-2.5 py-1 text-xs font-medium tracking-wide capitalize",
        paymentStyles[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {status}
    </span>
  );
}

import { cn } from "@/lib/utils";

const styles: Record<string, string> = {
  pending: "bg-accent text-accent-foreground",
  confirmed: "bg-secondary text-secondary-foreground",
  shipped: "bg-gold/25 text-foreground",
  delivered: "bg-success/15 text-success",
  cancelled: "bg-destructive/10 text-destructive",
};

export function OrderStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-block px-2.5 py-1 text-xs font-medium tracking-wide capitalize",
        styles[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {status}
    </span>
  );
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { Check, Plus, Star, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete, Empty, ErrorNote, Field, LoadingSkeleton, PageHeader, SaveButton } from "@/components/admin/common";
import { TablePagination } from "@/components/admin/table-pagination";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminDeleteReview, adminListProducts, adminListReviewsPage, adminModerateReview, adminSaveReview } from "@/lib/admin.functions";
import { pageBounds } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/reviews")({
  component: AdminReviews,
});

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("size-4", i <= rating ? "fill-gold text-gold" : "text-muted-foreground/40")} />
      ))}
    </span>
  );
}

const statusStyle: Record<string, string> = {
  approved: "bg-success/15 text-success",
  pending: "bg-accent text-accent-foreground",
  rejected: "bg-destructive/10 text-destructive",
};

function AdminReviews() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [adding, setAdding] = useState(false);

  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "reviews", "page", filter, page, pageSize],
    queryFn: () =>
      adminListReviewsPage({ data: { status: filter, ...pageBounds(page, pageSize) } }),
  });
  const products = useQuery({ queryKey: ["admin", "products"], queryFn: () => adminListProducts() });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

  const moderate = useMutation({
    mutationFn: (v: { id: string; status: "approved" | "rejected" | "pending" }) => adminModerateReview({ data: v }),
    onSuccess: () => {
      toast.success("Review updated");
      void refresh();
    },
    onError: () => toast.error("The review couldn't be updated"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminDeleteReview({ data: { id } }),
    onSuccess: () => {
      toast.success("Review deleted");
      void refresh();
    },
    onError: () => toast.error("The review couldn't be deleted"),
  });

  const filters = [
    { value: "all", label: "All" },
    { value: "pending", label: "Pending" },
    { value: "approved", label: "Approved" },
    { value: "rejected", label: "Rejected" },
  ];

  return (
    <div>
      <PageHeader title="Reviews" description="Moderate shopper reviews. Approved reviews show on the shop as social proof.">
        <Button onClick={() => setAdding(true)}><Plus /> Add review</Button>
      </PageHeader>

      <div className="mb-5 flex flex-wrap gap-1 rounded-md border bg-card p-1 w-fit">
        {filters.map((f) => (
          <button key={f.value} type="button" onClick={() => { setFilter(f.value); setPage(1); }}
            className={cn("rounded px-3 py-1 text-sm transition-colors", filter === f.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            {f.label}
          </button>
        ))}
      </div>

      {isPending ? (
        <LoadingSkeleton />
      ) : isError ? (
        <ErrorNote />
      ) : data.items.length === 0 ? (
        <Empty message="No reviews here yet." />
      ) : (
        <ul className="space-y-4">
          {data.items.map((r) => {
            const product = (r as { products?: { name: string } | null }).products;
            return (
              <li key={r.id} className="rounded-xl border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Stars rating={r.rating} />
                      <span className="font-medium">{r.reviewer_name}</span>
                      <span className={cn("rounded px-2 py-0.5 text-xs font-medium capitalize", statusStyle[r.status])}>{r.status}</span>
                      {r.is_demo ? <span className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">demo</span> : null}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {product?.name ?? "Product"} · {format(new Date(r.created_at), "d MMM yyyy")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {r.status !== "approved" ? (
                      <Button variant="outline" size="sm" onClick={() => moderate.mutate({ id: r.id, status: "approved" })}>
                        <Check /> Approve
                      </Button>
                    ) : null}
                    {r.status !== "rejected" ? (
                      <Button variant="ghost" size="sm" onClick={() => moderate.mutate({ id: r.id, status: "rejected" })}>
                        <X /> Reject
                      </Button>
                    ) : null}
                    <ConfirmDelete
                      trigger={<Button variant="ghost" size="icon" aria-label="Delete review"><Trash2 /></Button>}
                      title="Delete this review?"
                      description="It will be removed from the shop permanently."
                      onConfirm={() => remove.mutate(r.id)}
                      pending={remove.isPending}
                    />
                  </div>
                </div>
                <p className="mt-3 text-sm">{r.comment}</p>
              </li>
            );
          })}
        </ul>
      )}
      {data && data.count > 0 ? (
        <TablePagination
          page={page}
          pageSize={pageSize}
          total={data.count}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        />
      ) : null}

      <AddReviewDialog open={adding} onClose={() => setAdding(false)} products={products.data ?? []} onSaved={refresh} />
    </div>
  );
}

function AddReviewDialog({
  open,
  onClose,
  products,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  products: { id: string; name: string }[];
  onSaved: () => void;
}) {
  const [productId, setProductId] = useState("");
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [isDemo, setIsDemo] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      adminSaveReview({
        data: { product_id: productId, reviewer_name: name.trim(), rating, comment: comment.trim(), status: "approved", is_demo: isDemo },
      }),
    onSuccess: () => {
      toast.success("Review added");
      setProductId(""); setName(""); setRating(5); setComment(""); setIsDemo(true); setError(null);
      onClose();
      onSaved();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "The review couldn't be saved."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!productId) return setError("Choose a product.");
    if (name.trim().length < 1) return setError("Enter a reviewer name.");
    if (comment.trim().length < 1) return setError("Enter a comment.");
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl font-medium">Add review</DialogTitle>
          <DialogDescription>Add a genuine review, or a demo review to showcase social proof.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field label="Product">
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger><SelectValue placeholder="Choose a perfume" /></SelectTrigger>
              <SelectContent>
                {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Reviewer name">
              <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Rating">
              <Select value={String(rating)} onValueChange={(v) => setRating(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[5, 4, 3, 2, 1].map((n) => <SelectItem key={n} value={String(n)}>{n} star{n > 1 ? "s" : ""}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="Comment">
            <Textarea value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} />
          </Field>
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={isDemo} onCheckedChange={setIsDemo} /> Mark as demo review
          </label>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <SaveButton pending={save.isPending}>Add review</SaveButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
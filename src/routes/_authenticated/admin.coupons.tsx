import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { Pencil, Plus, Trash2 } from "lucide-react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminDeleteCoupon, adminListCouponsPage, adminSaveCoupon, adminSetCouponActive } from "@/lib/admin.functions";
import { optimisticPageUpdate } from "@/lib/optimistic";
import { pageBounds } from "@/lib/pagination";
import { formatRs } from "@/lib/site";

export const Route = createFileRoute("/_authenticated/admin/coupons")({
  component: AdminCoupons,
});

interface CouponForm {
  id: string | null;
  code: string;
  discount_type: "percent" | "fixed";
  discount_value: string;
  min_order_amount: string;
  max_uses: string;
  expires_at: string;
  is_active: boolean;
}

const emptyForm: CouponForm = {
  id: null,
  code: "",
  discount_type: "percent",
  discount_value: "",
  min_order_amount: "0",
  max_uses: "",
  expires_at: "",
  is_active: true,
};

function AdminCoupons() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CouponForm | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "coupons", "page", page, pageSize],
    queryFn: () => adminListCouponsPage({ data: pageBounds(page, pageSize) }),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin", "coupons"] });

  const save = useMutation({
    mutationFn: (f: CouponForm) =>
      adminSaveCoupon({
        data: {
          id: f.id,
          code: f.code.trim().toUpperCase(),
          discount_type: f.discount_type,
          discount_value: Number(f.discount_value),
          min_order_amount: Number(f.min_order_amount || 0),
          max_uses: f.max_uses.trim() === "" ? null : Number(f.max_uses),
          expires_at: f.expires_at ? `${f.expires_at}T23:59:59Z` : null,
          is_active: f.is_active,
        },
      }),
    onSuccess: () => {
      toast.success("Coupon saved");
      setForm(null);
      void refresh();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "The coupon couldn't be saved."),
  });

  const toggle = useMutation({
    mutationFn: (v: { id: string; is_active: boolean }) => adminSetCouponActive({ data: v }),
    onMutate: (v) =>
      optimisticPageUpdate<{ id: string; is_active: boolean }>(
        queryClient,
        ["admin", "coupons", "page"],
        v.id,
        { is_active: v.is_active },
      ),
    onError: (_err, _v, rollback) => {
      rollback?.();
      toast.error("The coupon couldn't be updated");
    },
    onSettled: () => void refresh(),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminDeleteCoupon({ data: { id } }),
    onSuccess: () => {
      toast.success("Coupon deleted");
      void refresh();
    },
    onError: () => toast.error("The coupon couldn't be deleted"),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError(null);
    if (!/^[A-Z0-9_-]{3,30}$/.test(form.code.trim().toUpperCase())) return setError("Code: 3-30 uppercase letters, digits, - or _.");
    const value = Number(form.discount_value);
    if (!Number.isInteger(value) || value < 1) return setError("Discount value must be a positive whole number.");
    if (form.discount_type === "percent" && value > 100) return setError("Percent discount can't exceed 100.");
    save.mutate(form);
  };

  return (
    <div>
      <PageHeader title="Coupons" description="Discount codes shoppers can apply at checkout.">
        <Button onClick={() => { setError(null); setForm(emptyForm); }}><Plus /> Add coupon</Button>
      </PageHeader>

      {isPending ? (
        <LoadingSkeleton />
      ) : isError ? (
        <ErrorNote />
      ) : data.items.length === 0 ? (
        <Empty message="No coupons yet. Create a welcome code to reward first orders." />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Min order</TableHead>
                <TableHead>Uses</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Active</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono font-medium">{c.code}</TableCell>
                  <TableCell>{c.discount_type === "percent" ? `${c.discount_value}%` : formatRs(c.discount_value)}</TableCell>
                  <TableCell className="tabular-nums">{formatRs(c.min_order_amount)}</TableCell>
                  <TableCell className="tabular-nums">{c.used_count}{c.max_uses != null ? ` / ${c.max_uses}` : ""}</TableCell>
                  <TableCell className="text-muted-foreground">{c.expires_at ? format(new Date(c.expires_at), "d MMM yyyy") : "Never"}</TableCell>
                  <TableCell><Switch checked={c.is_active} onCheckedChange={(v) => toggle.mutate({ id: c.id, is_active: v })} /></TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="outline" size="icon" aria-label="Edit" onClick={() => {
                        setError(null);
                        setForm({
                          id: c.id,
                          code: c.code,
                          discount_type: c.discount_type as "percent" | "fixed",
                          discount_value: String(c.discount_value),
                          min_order_amount: String(c.min_order_amount),
                          max_uses: c.max_uses != null ? String(c.max_uses) : "",
                          expires_at: c.expires_at ? format(new Date(c.expires_at), "yyyy-MM-dd") : "",
                          is_active: c.is_active,
                        });
                      }}><Pencil /></Button>
                      <ConfirmDelete
                        trigger={<Button variant="ghost" size="icon" aria-label="Delete"><Trash2 /></Button>}
                        title={`Delete ${c.code}?`}
                        description="Shoppers will no longer be able to use this code."
                        onConfirm={() => remove.mutate(c.id)}
                        pending={remove.isPending}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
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

      <Dialog open={form !== null} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-medium">{form?.id ? "Edit coupon" : "Add coupon"}</DialogTitle>
            <DialogDescription>Codes are uppercase, e.g. WELCOME10.</DialogDescription>
          </DialogHeader>
          {form ? (
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <Field label="Code">
                <Input value={form.code} maxLength={30} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} className="font-mono" />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Type">
                  <Select value={form.discount_type} onValueChange={(v) => setForm({ ...form, discount_type: v as "percent" | "fixed" })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percent">Percent (%)</SelectItem>
                      <SelectItem value="fixed">Fixed (Rs.)</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Value">
                  <Input inputMode="numeric" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} />
                </Field>
                <Field label="Min order (Rs.)">
                  <Input inputMode="numeric" value={form.min_order_amount} onChange={(e) => setForm({ ...form, min_order_amount: e.target.value })} />
                </Field>
                <Field label="Max uses" hint="Empty = unlimited">
                  <Input inputMode="numeric" value={form.max_uses} onChange={(e) => setForm({ ...form, max_uses: e.target.value })} />
                </Field>
              </div>
              <Field label="Expires" hint="Empty = never expires">
                <Input type="date" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} />
              </Field>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={form.is_active} onCheckedChange={(c) => setForm({ ...form, is_active: c })} /> Active
              </label>
              {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancel</Button>
                <SaveButton pending={save.isPending}>Save coupon</SaveButton>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete, Empty, ErrorNote, Field, LoadingSkeleton, PageHeader, SaveButton } from "@/components/admin/common";
import { TablePagination } from "@/components/admin/table-pagination";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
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
import {
  adminDeleteProduct,
  adminListProducts,
  adminListProductsPage,
  adminSaveProduct,
  adminSetProductActive,
  adminSetProductFeatured,
} from "@/lib/admin.functions";
import { optimisticPageUpdate } from "@/lib/optimistic";
import { pageBounds } from "@/lib/pagination";
import { importProductImageFromLink, uploadProductImage } from "@/lib/product-images.functions";
import { CATEGORIES, formatRs, isCategory, type Category } from "@/lib/site";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/products")({
  component: AdminProducts,
});

interface ProductForm {
  id: string | null;
  name: string;
  description: string;
  category: Category;
  price: string;
  salePrice: string;
  stock: string;
  imageUrl: string | null;
  isActive: boolean;
  isFeatured: boolean;
}

const emptyForm: ProductForm = {
  id: null,
  name: "",
  description: "",
  category: "unisex",
  price: "",
  salePrice: "",
  stock: "",
  imageUrl: null,
  isActive: true,
  isFeatured: false,
};

function AdminProducts() {
  const queryClient = useQueryClient();
  const upload = useServerFn(uploadProductImage);
  const importFromLink = useServerFn(importProductImageFromLink);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [fileBoxKey, setFileBoxKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const debouncedSearch = useDebouncedValue(search);
  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "products", "page", page, pageSize, debouncedSearch],
    queryFn: () =>
      adminListProductsPage({
        data: { ...pageBounds(page, pageSize), search: debouncedSearch },
      }),
  });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin"] }),
      queryClient.invalidateQueries({ queryKey: ["products"] }),
    ]);

  const save = useMutation({
    mutationFn: async (v: { form: ProductForm; file: File | null }) => {
      let imageUrl = v.form.imageUrl;
      if (v.file) {
        const body = new FormData();
        body.append("file", v.file);
        imageUrl = (await upload({ data: body })).url;
      }
      const price = Number(v.form.price);
      const salePrice = v.form.salePrice.trim() === "" ? null : Number(v.form.salePrice);
      const stock = v.form.stock.trim() === "" ? null : Number(v.form.stock);
      await adminSaveProduct({
        data: {
          id: v.form.id,
          name: v.form.name.trim(),
          description: v.form.description.trim(),
          category: v.form.category,
          price,
          sale_price: salePrice,
          stock,
          is_featured: v.form.isFeatured,
          is_active: v.form.isActive,
          image_url: imageUrl,
        },
      });
    },
    onSuccess: () => {
      toast.success("Product saved");
      setForm(null);
      setFile(null);
      void refresh();
    },
    onError: (e) => setFormError(e instanceof Error ? e.message : "The product couldn't be saved."),
  });

  const fetchLink = useMutation({
    mutationFn: (value: string) => importFromLink({ data: { link: value } }),
    onSuccess: (result) => {
      if (!result.ok) return setFormError(result.error);
      setFormError(null);
      setFile(null);
      setFileBoxKey((k) => k + 1);
      setLink("");
      setForm((c) => (c ? { ...c, imageUrl: result.url } : c));
      toast.success("Picture fetched. Press Save product to keep it.");
    },
    onError: () => setFormError("The picture couldn't be fetched."),
  });

  const toggleActive = useMutation({
    mutationFn: (v: { id: string; isActive: boolean }) => adminSetProductActive({ data: { id: v.id, is_active: v.isActive } }),
    onMutate: (v) =>
      optimisticPageUpdate<{ id: string; is_active: boolean }>(
        queryClient,
        ["admin", "products", "page"],
        v.id,
        { is_active: v.isActive },
      ),
    onError: (_err, _v, rollback) => {
      rollback?.();
      toast.error("The product couldn't be updated");
    },
    onSettled: () => void refresh(),
  });

  const toggleFeatured = useMutation({
    mutationFn: (v: { id: string; isFeatured: boolean }) => adminSetProductFeatured({ data: { id: v.id, is_featured: v.isFeatured } }),
    onMutate: (v) =>
      optimisticPageUpdate<{ id: string; is_featured: boolean }>(
        queryClient,
        ["admin", "products", "page"],
        v.id,
        { is_featured: v.isFeatured },
      ),
    onError: (_err, _v, rollback) => {
      rollback?.();
      toast.error("The product couldn't be updated");
    },
    onSettled: () => void refresh(),
  });

  const remove = useMutation({
    mutationFn: (id: string) => adminDeleteProduct({ data: { id } }),
    onSuccess: () => {
      toast.success("Product deleted");
      void refresh();
    },
    onError: () => toast.error("The product couldn't be deleted"),
  });

  const openForm = (next: ProductForm) => {
    setFormError(null);
    setFile(null);
    setLink("");
    setForm(next);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setFormError(null);
    const price = Number(form.price);
    if (form.name.trim().length < 2) return setFormError("Please enter a product name.");
    if (!Number.isInteger(price) || price < 0) return setFormError("Enter the price in whole rupees, e.g. 2500.");
    if (form.salePrice.trim() !== "" && (!Number.isInteger(Number(form.salePrice)) || Number(form.salePrice) < 0))
      return setFormError("Sale price must be whole rupees (or empty).");
    if (form.stock.trim() !== "" && (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0))
      return setFormError("Stock must be a whole number (or empty).");
    save.mutate({ form, file });
  };

  return (
    <div>
      <PageHeader title="Products" description="Your perfume collection, stock and pricing.">
        <Button onClick={() => openForm(emptyForm)}><Plus /> Add product</Button>
      </PageHeader>

      <div className="relative mt-5 max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search perfumes"
          aria-label="Search perfumes"
          className="h-10 pl-9"
        />
      </div>

      {isPending ? (
        <LoadingSkeleton />
      ) : isError ? (
        <ErrorNote message="Products didn't load. Please refresh." />
      ) : data.items.length === 0 ? (
        <Empty message={debouncedSearch ? "No perfumes match that search." : "No products yet. Add your first perfume."} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {data.items.map((p) => (
            <li key={p.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-4 px-4 py-3 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto]">
              <div className="h-16 w-14 overflow-hidden rounded bg-muted">
                {p.image_url ? <img src={p.image_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-2 truncate font-display text-xl font-medium">
                  {p.name}
                  {p.is_featured ? <Star className="size-4 fill-gold text-gold" /> : null}
                </p>
                <p className="text-sm text-muted-foreground capitalize">
                  {p.category} · {formatRs(p.price)}
                  {p.sale_price != null ? ` → ${formatRs(p.sale_price)}` : ""}
                  {p.stock != null ? ` · ${p.stock} in stock` : ""}
                  {p.is_active ? "" : " · Hidden"}
                </p>
              </div>
              <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={p.is_featured ? "Unfeature" : "Feature"}
                  onClick={() => toggleFeatured.mutate({ id: p.id, isFeatured: !p.is_featured })}
                >
                  <Star className={cn(p.is_featured && "fill-gold text-gold")} />
                </Button>
                <label className="mr-1 flex items-center gap-2 text-sm text-muted-foreground">
                  <Switch checked={p.is_active} aria-label={`Show ${p.name} in shop`} onCheckedChange={(c) => toggleActive.mutate({ id: p.id, isActive: c })} />
                  In shop
                </label>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={`Edit ${p.name}`}
                  onClick={() =>
                    openForm({
                      id: p.id,
                      name: p.name,
                      description: p.description,
                      category: isCategory(p.category) ? p.category : "unisex",
                      price: String(p.price),
                      salePrice: p.sale_price != null ? String(p.sale_price) : "",
                      stock: p.stock != null ? String(p.stock) : "",
                      imageUrl: p.image_url,
                      isActive: p.is_active,
                      isFeatured: p.is_featured,
                    })
                  }
                >
                  <Pencil />
                </Button>
                <ConfirmDelete
                  trigger={<Button variant="ghost" size="icon" aria-label={`Delete ${p.name}`}><Trash2 /></Button>}
                  title={`Delete ${p.name}?`}
                  description="It will be removed from the shop. Past orders keep its name and price."
                  onConfirm={() => remove.mutate(p.id)}
                  pending={remove.isPending}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {data && data.count > 0 ? (
        <TablePagination
          page={page}
          pageSize={pageSize}
          total={data.count}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      ) : null}

      <Dialog open={form !== null} onOpenChange={(open) => !open && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-medium">{form?.id ? "Edit product" : "Add product"}</DialogTitle>
            <DialogDescription>Details shown to shoppers in the collection.</DialogDescription>
          </DialogHeader>
          {form ? (
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <Field label="Name">
                <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Description">
                <Textarea value={form.description} maxLength={500} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Category">
                  <Select value={form.category} onValueChange={(v) => isCategory(v) && setForm({ ...form, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Price (Rs.)">
                  <Input inputMode="numeric" placeholder="2500" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
                </Field>
                <Field label="Sale price (Rs.)" hint="Optional. Leave empty for no sale.">
                  <Input inputMode="numeric" placeholder="—" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: e.target.value })} />
                </Field>
                <Field label="Stock" hint="Optional. Leave empty to not track.">
                  <Input inputMode="numeric" placeholder="—" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
                </Field>
              </div>
              <Field label="Picture" hint="JPG, PNG or WebP, up to 5 MB.">
                <div className="flex items-center gap-4">
                  {form.imageUrl && !file ? <img src={form.imageUrl} alt="" className="h-16 w-14 shrink-0 rounded object-cover" /> : null}
                  <Input key={fileBoxKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </div>
              </Field>
              <Field label="Or use a picture from a link">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <Input type="url" placeholder="https://…" value={link} maxLength={2000} onChange={(e) => setLink(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (link.trim()) fetchLink.mutate(link.trim()); } }} />
                  <Button type="button" variant="outline" disabled={!link.trim() || fetchLink.isPending} onClick={() => link.trim() && fetchLink.mutate(link.trim())}>
                    {fetchLink.isPending ? "Fetching…" : "Fetch"}
                  </Button>
                </div>
              </Field>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-3 text-sm">
                  <Switch checked={form.isActive} onCheckedChange={(c) => setForm({ ...form, isActive: c })} /> Show in shop
                </label>
                <label className="flex items-center gap-3 text-sm">
                  <Switch checked={form.isFeatured} onCheckedChange={(c) => setForm({ ...form, isFeatured: c })} /> Featured
                </label>
              </div>
              {formError ? <p role="alert" className="text-sm text-destructive">{formError}</p> : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancel</Button>
                <SaveButton pending={save.isPending || fetchLink.isPending}>Save product</SaveButton>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { importProductImageFromLink, uploadProductImage } from "@/lib/product-images.functions";
import { CATEGORIES, formatRs, isCategory, type Category } from "@/lib/site";

export const Route = createFileRoute("/_authenticated/admin/products")({
  component: AdminProducts,
});

interface ProductForm {
  id: string | null;
  name: string;
  description: string;
  category: Category;
  price: string;
  imageUrl: string | null;
  isActive: boolean;
}

const emptyForm: ProductForm = {
  id: null,
  name: "",
  description: "",
  category: "unisex",
  price: "",
  imageUrl: null,
  isActive: true,
};

async function loadProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("id, name, description, category, price, image_url, is_active")
    .order("created_at", { ascending: false })
    .order("id")
    .limit(500);
  if (error) throw new Error("Could not load products");
  return data;
}

function AdminProducts() {
  const queryClient = useQueryClient();
  const upload = useServerFn(uploadProductImage);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const importFromLink = useServerFn(importProductImageFromLink);
  const [link, setLink] = useState("");
  // Changing this number empties the "choose a file" box after a link is used instead.
  const [fileBoxKey, setFileBoxKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isPending, isError } = useQuery({
    queryKey: ["admin", "products"],
    queryFn: loadProducts,
  });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin"] }),
      queryClient.invalidateQueries({ queryKey: ["products"] }),
    ]);

  const save = useMutation({
    mutationFn: async (v: { form: ProductForm; file: File | null; price: number }) => {
      let imageUrl = v.form.imageUrl;
      if (v.file) {
        const body = new FormData();
        body.append("file", v.file);
        imageUrl = (await upload({ data: body })).url;
      }
      const values = {
        name: v.form.name.trim(),
        description: v.form.description.trim(),
        category: v.form.category,
        price: v.price,
        image_url: imageUrl,
        is_active: v.form.isActive,
      };
      const { error } = v.form.id
        ? await supabase.from("products").update(values).eq("id", v.form.id)
        : await supabase.from("products").insert(values);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Product saved");
      setForm(null);
      setFile(null);
      void refresh();
    },
    onError: () => setFormError("The product couldn't be saved. Please try again."),
  });

  const fetchLink = useMutation({
    mutationFn: (value: string) => importFromLink({ data: { link: value } }),
    onSuccess: (result) => {
      if (!result.ok) return setFormError(result.error);
      setFormError(null);
      setFile(null);
      setFileBoxKey((k) => k + 1);
      setLink("");
      setForm((current) => (current ? { ...current, imageUrl: result.url } : current));
      toast.success("Picture fetched. Press Save product to keep it.");
    },
    onError: () => setFormError("The picture couldn't be fetched. Please try again."),
  });

  const fetchFromLink = () => {
    const value = link.trim();
    if (!value || fetchLink.isPending) return;
    setFormError(null);
    fetchLink.mutate(value);
  };

  const toggleActive = useMutation({
    mutationFn: async (v: { id: string; isActive: boolean }) => {
      const { error } = await supabase.from("products").update({ is_active: v.isActive }).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => void refresh(),
    onError: () => toast.error("The product couldn't be updated"),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) throw error;
    },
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
    if (!Number.isInteger(price) || price < 0) {
      return setFormError("Please enter the price in whole rupees, e.g. 2500.");
    }
    save.mutate({ form, file, price });
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-medium">Products</h1>
        <Button onClick={() => openForm(emptyForm)}>
          <Plus />
          Add product
        </Button>
      </div>

      {isPending ? (
        <p className="mt-6 text-muted-foreground">Loading...</p>
      ) : isError ? (
        <p className="mt-6 text-destructive">Products didn't load. Please refresh.</p>
      ) : data.length === 0 ? (
        <p className="mt-6 border bg-card p-6 text-muted-foreground">
          No products yet. Add your first perfume.
        </p>
      ) : (
        <ul className="mt-6 divide-y border bg-card">
          {data.map((p) => (
            <li
              key={p.id}
              data-testid="product-row"
              className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-4 px-4 py-3 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto]"
            >
              <div className="h-16 w-14 overflow-hidden bg-muted">
                {p.image_url ? (
                  <img src={p.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : null}
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-xl font-medium">{p.name}</p>
                <p className="text-sm text-muted-foreground capitalize">
                  {p.category} · {formatRs(p.price)}
                  {p.is_active ? "" : " · Hidden"}
                </p>
              </div>
              <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-1">
                <label className="mr-2 flex items-center gap-2 text-sm text-muted-foreground">
                  <Switch
                    checked={p.is_active}
                    aria-label={`Show ${p.name} in shop`}
                    onCheckedChange={(checked) => toggleActive.mutate({ id: p.id, isActive: checked })}
                  />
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
                      imageUrl: p.image_url,
                      isActive: p.is_active,
                    })
                  }
                >
                  <Pencil />
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${p.name}`}>
                      <Trash2 />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete {p.name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        It will be removed from the shop. Past orders keep its name and price.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep product</AlertDialogCancel>
                      <AlertDialogAction onClick={() => remove.mutate(p.id)}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={form !== null} onOpenChange={(open) => (open ? null : setForm(null))}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-medium">
              {form?.id ? "Edit product" : "Add product"}
            </DialogTitle>
            <DialogDescription>Details shown to shoppers in the collection.</DialogDescription>
          </DialogHeader>
          {form ? (
            <form onSubmit={onSubmit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="product-name">Name</Label>
                <Input
                  id="product-name"
                  value={form.name}
                  maxLength={100}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-description">Description</Label>
                <Textarea
                  id="product-description"
                  value={form.description}
                  maxLength={500}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="product-category">Category</Label>
                  <Select
                    value={form.category}
                    onValueChange={(value) => {
                      if (isCategory(value)) setForm({ ...form, category: value });
                    }}
                  >
                    <SelectTrigger id="product-category">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="product-price">Price (Rs.)</Label>
                  <Input
                    id="product-price"
                    inputMode="numeric"
                    placeholder="2500"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-image">Picture</Label>
                <div className="flex items-center gap-4">
                  {form.imageUrl && !file ? (
                    <img src={form.imageUrl} alt="" className="h-16 w-14 shrink-0 object-cover" />
                  ) : null}
                  <Input
                    key={fileBoxKey}
                    id="product-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <p className="text-xs text-muted-foreground">JPG, PNG or WebP, up to 5 MB.</p>
                <Label htmlFor="product-image-link" className="pt-2">
                  Or use a picture from a link
                </Label>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                  <Input
                    id="product-image-link"
                    type="url"
                    inputMode="url"
                    placeholder="https://..."
                    value={link}
                    maxLength={2000}
                    onChange={(e) => setLink(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        fetchFromLink();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!link.trim() || fetchLink.isPending}
                    onClick={fetchFromLink}
                  >
                    {fetchLink.isPending ? "Fetching..." : "Fetch picture"}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Paste a picture's address or a post link. The picture is copied into your shop.
                </p>
              </div>
              <label className="flex items-center gap-3 text-sm">
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(checked) => setForm({ ...form, isActive: checked })}
                />
                Show in shop
              </label>
              {formError ? (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={save.isPending || fetchLink.isPending}>
                  {save.isPending ? "Saving..." : "Save product"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

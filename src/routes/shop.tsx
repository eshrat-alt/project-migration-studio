import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { PageHeader } from "@/components/page-header";
import { ProductGrid } from "@/components/product-card";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isSort, listProducts, SORTS } from "@/lib/product-list";
import { activeProductsQuery } from "@/lib/products";
import { CATEGORIES, isCategory } from "@/lib/site";
import { cn } from "@/lib/utils";

interface ShopSearch {
  q?: string;
  category?: string;
  sort?: string;
}

const text = (value: unknown) => (typeof value === "string" || typeof value === "number" ? String(value) : "");

export const Route = createFileRoute("/shop")({
  validateSearch: (s: Record<string, unknown>): ShopSearch => {
    const q = text(s["q"]);
    const category = text(s["category"]);
    const sort = text(s["sort"]);
    return { ...(q ? { q } : {}), ...(category ? { category } : {}), ...(sort ? { sort } : {}) };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(activeProductsQuery),
  head: () => ({
    meta: [
      { title: "Shop All Perfumes | Alyara Perfumes" },
      {
        name: "description",
        content: "Browse every Alyara perfume for men, women and unisex. Search, compare prices and pay with Cash on Delivery.",
      },
      { property: "og:title", content: "Shop All Perfumes | Alyara Perfumes" },
      { property: "og:description", content: "Every Alyara perfume for men, women and unisex, with Cash on Delivery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Shop,
  errorComponent: ShopError,
  notFoundComponent: () => (
    <SiteShell>
      <p className="py-24 text-center text-muted-foreground">Page not found.</p>
    </SiteShell>
  ),
});

function ShopError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <SiteShell>
      <div className="py-24 text-center">
        <h1 className="text-3xl">The collection didn't load</h1>
        <p className="mt-2 text-muted-foreground">Please try again in a moment.</p>
        <Button
          className="mt-6"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Try again
        </Button>
      </div>
    </SiteShell>
  );
}

function Shop() {
  const { data: products } = useSuspenseQuery(activeProductsQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [query, setQuery] = useState(search.q ?? "");
  const current = CATEGORIES.find((c) => c.value === search.category);
  const sort = isSort(search.sort) ? search.sort : "featured";
  const visible = listProducts(products, { q: search.q ?? "", category: search.category, sort });

  // A menu or footer link to the shop clears the search, so clear the box too.
  useEffect(() => {
    if (!search.q) setQuery("");
  }, [search.q]);

  const update = (change: { q?: string; category?: string; sort?: string }) => {
    const next = { q: search.q ?? "", category: current?.value ?? "", sort, ...change };
    void navigate({
      to: ".",
      search: {
        ...(next.q.trim() ? { q: next.q } : {}),
        ...(isCategory(next.category) ? { category: next.category } : {}),
        ...(next.sort !== "featured" ? { sort: next.sort } : {}),
      },
      replace: true,
      resetScroll: false,
    });
  };

  return (
    <SiteShell>
      <PageHeader
        crumb="Shop"
        title={current ? `Perfumes for ${current.value === "unisex" ? "Everyone" : current.label}` : "All Perfumes"}
        intro={current ? current.text : "Find the fragrance that defines you."}
      />

      <div className="mx-auto max-w-7xl px-5 py-10 md:py-14">
        <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative lg:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search perfumes by name"
              placeholder="Search perfumes by name..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                update({ q: e.target.value });
              }}
              className="h-11 bg-card pl-9"
            />
          </div>
          <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
            {[{ value: "", label: "All" }, ...CATEGORIES].map((c) => {
              const active = (current?.value ?? "") === c.value;
              return (
                <Button
                  key={c.label}
                  variant={active ? "default" : "outline"}
                  aria-pressed={active}
                  className={cn("h-11 px-4 sm:px-5", !active && "bg-transparent")}
                  onClick={() => update({ category: c.value })}
                >
                  {c.label}
                </Button>
              );
            })}
          </div>
          <Select value={sort} onValueChange={(value) => update({ sort: value })}>
            <SelectTrigger aria-label="Sort perfumes" className="h-11 w-full bg-card sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <p role="status" className="mt-8 mb-6 text-sm text-muted-foreground">
          {visible.length} {visible.length === 1 ? "perfume" : "perfumes"}
        </p>

        {visible.length === 0 ? (
          <div className="border-y py-16 text-center">
            <p className="font-display text-3xl">No perfumes found.</p>
            <Button
              variant="outline"
              className="mt-6 h-11 bg-transparent px-6"
              onClick={() => update({ q: "", category: "" })}
            >
              Show all perfumes
            </Button>
          </div>
        ) : (
          <ProductGrid products={visible} replayKey={`${current?.value ?? "all"}-${sort}`} />
        )}
      </div>
    </SiteShell>
  );
}

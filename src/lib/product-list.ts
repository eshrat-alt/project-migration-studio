import type { ShopProduct } from "./products";
import { isCategory } from "./site";

export const SORTS = [
  { value: "featured", label: "Featured" },
  { value: "newest", label: "Newest first" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
] as const;

export type Sort = (typeof SORTS)[number]["value"];

export function isSort(value: unknown): value is Sort {
  return SORTS.some((s) => s.value === value);
}

/** Products of a category (all when it isn't a known one) whose name contains the search text. */
export function listProducts(
  products: readonly ShopProduct[],
  { q = "", category, sort = "featured" }: { q?: string; category?: string | undefined; sort?: Sort },
): ShopProduct[] {
  const term = q.toLowerCase().trim();
  const found = products.filter(
    (p) => (!isCategory(category) || p.category === category) && p.name.toLowerCase().includes(term),
  );
  // Products arrive oldest first, which is the shop's own ("featured") order.
  if (sort === "newest") return found.reverse();
  if (sort === "price-asc") return found.sort((a, b) => a.price - b.price);
  if (sort === "price-desc") return found.sort((a, b) => b.price - a.price);
  return found;
}

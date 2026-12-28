// Stock display rules shared by the shop and product pages.
// NULL stock means the perfume is not tracked; treat it as available.

export interface StockStatus {
  text: string;
  tone: "out" | "low" | "in";
  available: number | null;
}

export function stockStatus(stock: number | null): StockStatus {
  if (stock === null) return { text: "In stock", tone: "in", available: null };
  if (stock <= 0) return { text: "Out of stock", tone: "out", available: 0 };
  if (stock <= 5) return { text: `Only ${stock} left`, tone: "low", available: stock };
  return { text: `${stock} in stock`, tone: "in", available: stock };
}

/** Maximum quantity a shopper can add for a product with the given stock. */
export function maxOrderQuantity(stock: number | null): number {
  if (stock === null) return 99;
  return Math.min(99, Math.max(0, stock));
}

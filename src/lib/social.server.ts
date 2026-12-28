// Server-only public social-proof reads (reviews, ratings, purchase counts).
// These expose only approved, shopper-safe data and run with the service-role client
// so demo reviews can also serve as social proof. Reached via social.functions.ts.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cached } from "./cache.server";
import { logError } from "./logger.server";

export interface ProductSocial {
  productId: string;
  unitsSold: number;
  reviewCount: number;
  avgRating: number;
}

const PUBLIC_TTL = 60_000;

export function getSocialProof(): Promise<ProductSocial[]> {
  return cached("social:proof", PUBLIC_TTL, ["products", "reviews", "orders"], async () => {
    const [products, top, reviews] = await Promise.all([
      supabaseAdmin.from("products").select("id").eq("is_active", true),
      supabaseAdmin.rpc("top_selling_products", { p_limit: 100 }),
      supabaseAdmin.from("reviews").select("product_id, rating").eq("status", "approved"),
    ]);
    const units = new Map<string, number>();
    for (const t of top.data ?? []) units.set(t.product_id, Number(t.units_sold ?? 0));
    const ratings = new Map<string, { sum: number; count: number }>();
    for (const r of reviews.data ?? []) {
      const cur = ratings.get(r.product_id) ?? { sum: 0, count: 0 };
      cur.sum += r.rating;
      cur.count += 1;
      ratings.set(r.product_id, cur);
    }
    return (products.data ?? []).map((p) => {
      const r = ratings.get(p.id);
      return {
        productId: p.id,
        unitsSold: units.get(p.id) ?? 0,
        reviewCount: r?.count ?? 0,
        avgRating: r ? Math.round((r.sum / r.count) * 10) / 10 : 0,
      };
    });
  });
}

export function getProductReviews(productId: string) {
  return cached(`reviews:${productId}`, PUBLIC_TTL, ["reviews"], async () => {
    const { data, error } = await supabaseAdmin
      .from("reviews")
      .select("id, reviewer_name, rating, comment, created_at, is_demo")
      .eq("product_id", productId)
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Could not load reviews");
    const reviews = data ?? [];
    const count = reviews.length;
    const avg = count ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 0;
    return { summary: { count, avg }, reviews };
  });
}

export function getHomeReviews() {
  return cached("social:home-reviews", PUBLIC_TTL, ["reviews"], async () => {
    const { data, error } = await supabaseAdmin
      .from("reviews")
      .select("id, reviewer_name, rating, comment, created_at, products(name)")
      .eq("status", "approved")
      .order("created_at", { ascending: false })
      .limit(6);
    if (error) throw new Error("Could not load reviews");
    return (data ?? []).map((r) => ({
      id: r.id,
      reviewerName: r.reviewer_name,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.created_at,
      productName: (r as { products?: { name: string } | null }).products?.name ?? "",
    }));
  });
}

// Fixed: `top` is already the unwrapped array; using `top.data` made this always empty.
export function getBestSellers(limit: number) {
  return cached(`social:best:${limit}`, PUBLIC_TTL, ["products", "orders"], async () => {
    const { data: top, error } = await supabaseAdmin.rpc("top_selling_products", { p_limit: limit });
    if (error) throw new Error("Could not load best sellers");
    const ids = (top ?? []).map((t) => t.product_id);
    if (ids.length === 0) return [];
    const { data: products } = await supabaseAdmin
      .from("products")
      .select("id, name, description, price, category, image_url, stock")
      .in("id", ids)
      .eq("is_active", true);
    const byId = new Map((products ?? []).map((p) => [p.id, p]));
    return (top ?? [])
      .map((t) => {
        const p = byId.get(t.product_id);
        if (!p) return null;
        return { ...p, unitsSold: Number(t.units_sold ?? 0) };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  });
}

export async function submitReview(input: {
  productId: string;
  reviewerName: string;
  rating: number;
  comment: string;
}): Promise<{ ok: boolean }> {
  const { data: product } = await supabaseAdmin
    .from("products")
    .select("id")
    .eq("id", input.productId)
    .eq("is_active", true)
    .maybeSingle();
  if (!product) return { ok: false };
  const { error } = await supabaseAdmin.from("reviews").insert({
    product_id: input.productId,
    reviewer_name: input.reviewerName,
    rating: input.rating,
    comment: input.comment,
    status: "pending",
    is_demo: false,
  });
  if (error) {
    logError("submitReview: insert failed", { error: error });
    return { ok: false };
  }
  return { ok: true };
}

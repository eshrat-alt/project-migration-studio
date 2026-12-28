// Server-only admin data operations. Every function here runs with the service-role
// Supabase client (bypasses RLS) and is only reachable through Clerk-guarded server
// functions in admin.functions.ts. Never import this module from client code.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cached } from "./cache.server";
import { escapeLike } from "./search";

function fail(message: string): never {
  throw new Error(message);
}

/* ------------------------------- Dashboard ------------------------------- */

// Counts only (no PII), cached briefly and invalidated on any admin write.
export function getNavCounts() {
  return cached("admin:nav-counts", 15_000, ["orders", "reviews", "messages"], async () => {
    const [orders, reviews, messages] = await Promise.all([
      supabaseAdmin.from("orders").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabaseAdmin.from("reviews").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabaseAdmin.from("contact_messages").select("id", { count: "exact", head: true }),
    ]);
    return {
      pendingOrders: orders.count ?? 0,
      pendingReviews: reviews.count ?? 0,
      messages: messages.count ?? 0,
    };
  });
}

export async function getDashboard() {
  const [summary, customers, recent, lowStock, categories, topProducts] = await Promise.all([
    supabaseAdmin.rpc("dashboard_summary"),
    supabaseAdmin.rpc("customer_summaries", { _search: "" }),
    supabaseAdmin
      .from("orders")
      .select("id, order_number, customer_name, total, status, payment_status, created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(6),
    supabaseAdmin
      .from("products")
      .select("id, name, category, stock")
      .not("stock", "is", null)
      .lte("stock", 5)
      .order("stock", { ascending: true })
      .limit(8),
    supabaseAdmin.rpc("category_performance"),
    supabaseAdmin.rpc("top_selling_products", { p_limit: 5 }),
  ]);
  if (summary.error) fail("Could not load the dashboard");
  const s = summary.data?.[0];
  return {
    totalOrders: Number(s?.total_orders ?? 0),
    pendingOrders: Number(s?.pending_orders ?? 0),
    revenue: Number(s?.revenue ?? 0),
    totalProducts: Number(s?.total_products ?? 0),
    activeProducts: Number(s?.active_products ?? 0),
    lowStockCount: Number(s?.low_stock_products ?? 0),
    totalCustomers: customers.data?.length ?? 0,
    recentOrders: recent.data ?? [],
    lowStock: lowStock.data ?? [],
    categories: (categories.data ?? []).map((c) => ({
      category: c.category,
      unitsSold: Number(c.units_sold ?? 0),
      revenue: Number(c.revenue ?? 0),
    })),
    topProducts: (topProducts.data ?? []).map((p) => ({
      productId: p.product_id,
      name: p.product_name,
      unitsSold: Number(p.units_sold ?? 0),
      revenue: Number(p.revenue ?? 0),
    })),
  };
}

export async function getSalesReport(from: string | null, to: string | null, bucket: string) {
  const { data, error } = await supabaseAdmin.rpc("sales_report", {
    ...(from ? { p_from: from } : {}),
    ...(to ? { p_to: to } : {}),
    p_bucket: bucket,
  });
  if (error) fail("Could not load the sales report");
  return (data ?? []).map((r) => ({
    bucket: r.bucket_start,
    orders: Number(r.orders_count ?? 0),
    revenue: Number(r.revenue ?? 0),
  }));
}

/* -------------------------------- Orders --------------------------------- */

export async function listOrders(opts: {
  status: string;
  search: string;
  from: string | null;
  to: string | null;
  limit: number;
  offset: number;
}) {
  let query = supabaseAdmin
    .from("orders")
    .select(
      "id, order_number, customer_name, customer_phone, customer_address, total, discount, coupon_code, status, payment_method, payment_status, created_at, order_items(id, product_name, unit_price, quantity)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range(opts.offset, opts.offset + opts.limit - 1);
  if (opts.status !== "all") query = query.eq("status", opts.status);
  if (opts.from) query = query.gte("created_at", opts.from);
  if (opts.to) query = query.lt("created_at", opts.to);
  const term = opts.search.trim();
  if (term) {
    const digits = term.replace(/[^0-9]/g, "");
    const like = `%${escapeLike(term)}%`;
    query = digits
      ? query.or(`customer_name.ilike.${like},customer_phone.ilike.${like},order_number.eq.${Number(term) || -1}`)
      : query.or(`customer_name.ilike.${like},customer_phone.ilike.${like}`);
  }
  const { data, error, count } = await query;
  if (error) fail("Could not load orders");
  return { orders: data ?? [], count: count ?? 0 };
}

export async function getOrderDetail(id: string) {
  const [order, history] = await Promise.all([
    supabaseAdmin
      .from("orders")
      .select(
        "id, order_number, customer_name, customer_phone, customer_address, total, discount, coupon_code, status, payment_method, payment_status, created_at, order_items(id, product_name, unit_price, quantity)",
      )
      .eq("id", id)
      .single(),
    supabaseAdmin
      .from("order_status_history")
      .select("id, status, note, created_at")
      .eq("order_id", id)
      .order("created_at", { ascending: true }),
  ]);
  if (order.error) fail("Order not found");
  return { order: order.data, history: history.data ?? [] };
}

export async function updateOrderStatus(id: string, status: string) {
  const { error } = await supabaseAdmin.from("orders").update({ status }).eq("id", id);
  if (error) fail("Could not update the order");
  return { ok: true };
}

export async function updatePaymentStatus(id: string, payment_status: string) {
  const { error } = await supabaseAdmin.from("orders").update({ payment_status }).eq("id", id);
  if (error) fail("Could not update the payment status");
  return { ok: true };
}

export async function deleteOrder(id: string) {
  const { error } = await supabaseAdmin.from("orders").delete().eq("id", id);
  if (error) fail("Could not delete the order");
  return { ok: true };
}

/* ------------------------------- Products -------------------------------- */

export interface ProductInput {
  id?: string | null;
  name: string;
  description: string;
  category: string;
  price: number;
  sale_price: number | null;
  stock: number | null;
  is_featured: boolean;
  is_active: boolean;
  image_url: string | null;
}

export async function listProducts() {
  const { data, error } = await supabaseAdmin
    .from("products")
    .select(
      "id, name, description, category, price, sale_price, stock, is_featured, image_url, is_active, created_at",
    )
    .order("created_at", { ascending: false })
    .order("id")
    .limit(500);
  if (error) fail("Could not load products");
  return data ?? [];
}

export async function saveProduct(input: ProductInput) {
  const values = {
    name: input.name,
    description: input.description,
    category: input.category,
    price: input.price,
    sale_price: input.sale_price,
    stock: input.stock,
    is_featured: input.is_featured,
    is_active: input.is_active,
    image_url: input.image_url,
  };
  const { error } = input.id
    ? await supabaseAdmin.from("products").update(values).eq("id", input.id)
    : await supabaseAdmin.from("products").insert(values);
  if (error) fail("Could not save the product");
  return { ok: true };
}

export async function setProductActive(id: string, is_active: boolean) {
  const { error } = await supabaseAdmin.from("products").update({ is_active }).eq("id", id);
  if (error) fail("Could not update the product");
  return { ok: true };
}

export async function setProductFeatured(id: string, is_featured: boolean) {
  const { error } = await supabaseAdmin.from("products").update({ is_featured }).eq("id", id);
  if (error) fail("Could not update the product");
  return { ok: true };
}

export async function deleteProduct(id: string) {
  const { error } = await supabaseAdmin.from("products").delete().eq("id", id);
  if (error) fail("Could not delete the product");
  return { ok: true };
}

/* ------------------------------- Customers ------------------------------- */

export async function listCustomers(search: string) {
  const { data, error } = await supabaseAdmin.rpc("customer_summaries", { _search: search });
  if (error) fail("Could not load customers");
  return (data ?? []).map((c) => ({
    phoneKey: c.phone_key,
    name: c.customer_name,
    phone: c.customer_phone,
    address: c.customer_address,
    orderCount: Number(c.order_count ?? 0),
    totalSpent: Number(c.total_spent ?? 0),
    firstOrderAt: c.first_order_at,
    lastOrderAt: c.last_order_at,
  }));
}

export async function listProfiles() {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, email, full_name, phone, address, is_blocked, created_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) fail("Could not load accounts");
  return data ?? [];
}

export async function setProfileBlocked(id: string, is_blocked: boolean) {
  const { error } = await supabaseAdmin.from("profiles").update({ is_blocked }).eq("id", id);
  if (error) fail("Could not update the account");
  return { ok: true };
}

/* -------------------------------- Coupons -------------------------------- */

export interface CouponInput {
  id?: string | null;
  code: string;
  discount_type: string;
  discount_value: number;
  min_order_amount: number;
  max_uses: number | null;
  expires_at: string | null;
  is_active: boolean;
}

export async function listCoupons() {
  const { data, error } = await supabaseAdmin
    .from("coupons")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) fail("Could not load coupons");
  return data ?? [];
}

export async function saveCoupon(input: CouponInput) {
  const values = {
    code: input.code,
    discount_type: input.discount_type,
    discount_value: input.discount_value,
    min_order_amount: input.min_order_amount,
    max_uses: input.max_uses,
    expires_at: input.expires_at,
    is_active: input.is_active,
  };
  const { error } = input.id
    ? await supabaseAdmin.from("coupons").update(values).eq("id", input.id)
    : await supabaseAdmin.from("coupons").insert(values);
  if (error) fail("Could not save the coupon (code must be 3-30 uppercase letters/digits)");
  return { ok: true };
}

export async function setCouponActive(id: string, is_active: boolean) {
  const { error } = await supabaseAdmin.from("coupons").update({ is_active }).eq("id", id);
  if (error) fail("Could not update the coupon");
  return { ok: true };
}

export async function deleteCoupon(id: string) {
  const { error } = await supabaseAdmin.from("coupons").delete().eq("id", id);
  if (error) fail("Could not delete the coupon");
  return { ok: true };
}

/* -------------------------------- Reviews -------------------------------- */

export interface ReviewInput {
  id?: string | null;
  product_id: string;
  reviewer_name: string;
  rating: number;
  comment: string;
  status: string;
  is_demo: boolean;
}

export async function listReviews(status: string) {
  let query = supabaseAdmin
    .from("reviews")
    .select("id, product_id, reviewer_name, rating, comment, status, is_demo, created_at, products(name)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (status !== "all") query = query.eq("status", status);
  const { data, error } = await query;
  if (error) fail("Could not load reviews");
  return data ?? [];
}

export async function saveReview(input: ReviewInput) {
  const values = {
    product_id: input.product_id,
    reviewer_name: input.reviewer_name,
    rating: input.rating,
    comment: input.comment,
    status: input.status,
    is_demo: input.is_demo,
  };
  const { error } = input.id
    ? await supabaseAdmin.from("reviews").update(values).eq("id", input.id)
    : await supabaseAdmin.from("reviews").insert(values);
  if (error) fail("Could not save the review");
  return { ok: true };
}

export async function moderateReview(id: string, status: string) {
  const { error } = await supabaseAdmin.from("reviews").update({ status }).eq("id", id);
  if (error) fail("Could not update the review");
  return { ok: true };
}

export async function deleteReview(id: string) {
  const { error } = await supabaseAdmin.from("reviews").delete().eq("id", id);
  if (error) fail("Could not delete the review");
  return { ok: true };
}

/* -------------------------------- Settings ------------------------------- */

export async function getSettings() {
  const { data, error } = await supabaseAdmin.from("store_settings").select("*").eq("id", true).single();
  if (error) fail("Could not load settings");
  return data;
}

export async function saveSettings(values: {
  shop_name: string;
  whatsapp_number: string;
  phone_display: string;
  contact_email: string | null;
  address: string | null;
  currency_symbol: string;
  notify_new_orders: boolean;
  notify_new_messages: boolean;
  instagram_url: string | null;
  facebook_url: string | null;
  tiktok_url: string | null;
}) {
  const { error } = await supabaseAdmin.from("store_settings").update(values).eq("id", true);
  if (error) fail("Could not save settings");
  return { ok: true };
}

/* -------------------------------- Messages ------------------------------- */

export async function listMessages() {
  const { data, error } = await supabaseAdmin
    .from("contact_messages")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) fail("Could not load messages");
  return data ?? [];
}

export async function deleteMessage(id: string) {
  const { error } = await supabaseAdmin.from("contact_messages").delete().eq("id", id);
  if (error) fail("Could not delete the message");
  return { ok: true };
}

/* ---------------------------------- FAQs --------------------------------- */

export async function listFaqs() {
  const { data, error } = await supabaseAdmin
    .from("faqs")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) fail("Could not load FAQs");
  return data ?? [];
}

export async function saveFaq(input: {
  id?: string | null;
  question: string;
  answer: string;
  category: string;
  sort_order: number;
  is_active: boolean;
}) {
  const values = {
    question: input.question,
    answer: input.answer,
    category: input.category,
    sort_order: input.sort_order,
    is_active: input.is_active,
  };
  const { error } = input.id
    ? await supabaseAdmin.from("faqs").update(values).eq("id", input.id)
    : await supabaseAdmin.from("faqs").insert(values);
  if (error) fail("Could not save the FAQ");
  return { ok: true };
}

export async function deleteFaq(id: string) {
  const { error } = await supabaseAdmin.from("faqs").delete().eq("id", id);
  if (error) fail("Could not delete the FAQ");
  return { ok: true };
}

/* ------------------------------ Newsletter ------------------------------- */

export async function listSubscribers() {
  const { data, error } = await supabaseAdmin
    .from("newsletter_subscribers")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) fail("Could not load subscribers");
  return data ?? [];
}

export async function deleteSubscriber(id: string) {
  const { error } = await supabaseAdmin.from("newsletter_subscribers").delete().eq("id", id);
  if (error) fail("Could not delete the subscriber");
  return { ok: true };
}

/* -------------------------------- Reports -------------------------------- */

export async function getTopProducts(limit: number) {
  const { data, error } = await supabaseAdmin.rpc("top_selling_products", { p_limit: limit });
  if (error) fail("Could not load best sellers");
  return (data ?? []).map((p) => ({
    productId: p.product_id,
    name: p.product_name,
    unitsSold: Number(p.units_sold ?? 0),
    revenue: Number(p.revenue ?? 0),
  }));
}

export async function getCategoryPerformance() {
  const { data, error } = await supabaseAdmin.rpc("category_performance");
  if (error) fail("Could not load category performance");
  return (data ?? []).map((c) => ({
    category: c.category,
    unitsSold: Number(c.units_sold ?? 0),
    revenue: Number(c.revenue ?? 0),
  }));
}
/* --------------------- Server-side paginated lists ----------------------- */

export async function listProductsPage(opts: { limit: number; offset: number; search: string }) {
  let query = supabaseAdmin
    .from("products")
    .select(
      "id, name, description, category, price, sale_price, stock, is_featured, image_url, is_active, created_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .order("id")
    .range(opts.offset, opts.offset + opts.limit - 1);
  const term = opts.search.trim();
  if (term) query = query.ilike("name", `%${escapeLike(term)}%`);
  const { data, error, count } = await query;
  if (error) fail("Could not load products");
  return { items: data ?? [], count: count ?? 0 };
}

export async function listReviewsPage(opts: { status: string; limit: number; offset: number }) {
  let query = supabaseAdmin
    .from("reviews")
    .select("id, product_id, reviewer_name, rating, comment, status, is_demo, created_at, products(name)", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(opts.offset, opts.offset + opts.limit - 1);
  if (opts.status !== "all") query = query.eq("status", opts.status);
  const { data, error, count } = await query;
  if (error) fail("Could not load reviews");
  return { items: data ?? [], count: count ?? 0 };
}

export async function listCouponsPage(opts: { limit: number; offset: number }) {
  const { data, error, count } = await supabaseAdmin
    .from("coupons")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(opts.offset, opts.offset + opts.limit - 1);
  if (error) fail("Could not load coupons");
  return { items: data ?? [], count: count ?? 0 };
}

export async function listMessagesPage(opts: { limit: number; offset: number }) {
  const { data, error, count } = await supabaseAdmin
    .from("contact_messages")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(opts.offset, opts.offset + opts.limit - 1);
  if (error) fail("Could not load messages");
  return { items: data ?? [], count: count ?? 0 };
}

export async function listSubscribersPage(opts: { limit: number; offset: number }) {
  const { data, error, count } = await supabaseAdmin
    .from("newsletter_subscribers")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(opts.offset, opts.offset + opts.limit - 1);
  if (error) fail("Could not load subscribers");
  return { items: data ?? [], count: count ?? 0 };
}

export async function listProfilesPage(opts: { limit: number; offset: number }) {
  const { data, error, count } = await supabaseAdmin
    .from("profiles")
    .select("id, email, full_name, phone, address, is_blocked, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(opts.offset, opts.offset + opts.limit - 1);
  if (error) fail("Could not load accounts");
  return { items: data ?? [], count: count ?? 0 };
}

// customer_summaries RPC currently returns all matching buyers; slice server-side
// so the client only receives one page, with the total available for pagination.
export async function listCustomersPage(opts: { search: string; limit: number; offset: number }) {
  const { data, error } = await supabaseAdmin.rpc("customer_summaries", { _search: opts.search });
  if (error) fail("Could not load customers");
  const all = data ?? [];
  return {
    count: all.length,
    items: all.slice(opts.offset, opts.offset + opts.limit).map((c) => ({
      phoneKey: c.phone_key,
      name: c.customer_name,
      phone: c.customer_phone,
      address: c.customer_address,
      orderCount: Number(c.order_count ?? 0),
      totalSpent: Number(c.total_spent ?? 0),
      firstOrderAt: c.first_order_at,
      lastOrderAt: c.last_order_at,
    })),
  };
}

export async function listActivity(limit = 50) {
  const { data, error } = await supabaseAdmin
    .from("admin_activity_log")
    .select("id, actor_email, actor_user_id, action, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("Could not load activity log");
  return data ?? [];
}

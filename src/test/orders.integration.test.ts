// @vitest-environment node
// Integration tests against a DEDICATED STAGING Supabase project.
//
// Run with: npm run test:integration
//
// Required environment (see .env.test.example — .env.test is gitignored):
//   TEST_DATABASE_URL, TEST_SUPABASE_URL, TEST_SUPABASE_SERVICE_ROLE_KEY
//
// Safety:
//   - The production .env file is never loaded here; only TEST_* variables are read.
//   - resolveTestTarget() refuses to run when any TEST_* value is missing,
//     equals a production value, or points at the production project.
//   - Every destructive operation goes through destructive(), which calls
//     assertNotProductionTarget() first.
//   - When no staging target is configured the suite is skipped.
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assertNotProductionTarget,
  isTestTargetConfigured,
  loadTestEnvFile,
  resolveTestTarget,
  type TestTarget,
} from "./test-db-guard";

// Only TEST_* keys are loaded, and only from .env.test (never .env).
loadTestEnvFile(path.resolve(process.cwd(), ".env.test"));

const configured = isTestTargetConfigured(process.env);

// If TEST_* variables are present but unsafe, this throws and fails the run
// loudly instead of silently skipping or touching production.
let target: TestTarget | null = null;
if (configured) {
  target = resolveTestTarget(process.env);
  // The Supabase server client is created lazily from these variables, so
  // pointing them at the staging project here guarantees every call below
  // (createOrder, cleanup queries) uses the staging project only.
  process.env["SUPABASE_URL"] = target.supabaseUrl;
  process.env["SUPABASE_SERVICE_ROLE_KEY"] = target.serviceRoleKey;
}

describe.skipIf(!configured)("orders integration (staging database)", () => {
  let supabaseAdmin: typeof import("@/integrations/supabase/client.server").supabaseAdmin;
  let createOrder: typeof import("@/lib/orders.server").createOrder;
  let product: { id: string; name: string; price: number; stock: number };
  let lowStock: { id: string; name: string; stock: number };
  const createdOrderIds: string[] = [];

  /** Runs a destructive operation only after re-checking the target is staging. */
  async function destructive<T>(operation: string, fn: () => PromiseLike<T>): Promise<T> {
    assertNotProductionTarget(target, operation);
    return Promise.resolve(fn());
  }

  const baseInput = (overrides: Record<string, unknown> = {}) => ({
    customerName: "Integration Test",
    customerPhone: "03001234567",
    customerAddress: "House 1, Test Street, Karachi",
    items: [{ productId: product.id, quantity: 1 }],
    trap: "",
    ...overrides,
  });

  async function stockOf(id: string): Promise<number> {
    const { data, error } = await supabaseAdmin.from("products").select("stock").eq("id", id).single();
    if (error) throw new Error(error.message);
    return data.stock ?? 0;
  }

  beforeAll(async () => {
    assertNotProductionTarget(target, "integration test setup");
    ({ supabaseAdmin } = await import("@/integrations/supabase/client.server"));
    ({ createOrder } = await import("@/lib/orders.server"));

    const { data: healthy, error: healthyError } = await supabaseAdmin
      .from("products")
      .select("id, name, price, stock")
      .eq("is_active", true)
      .gt("stock", 5)
      .order("created_at", { ascending: true })
      .limit(1)
      .single();
    if (healthyError || !healthy) throw new Error("No in-stock product available in the staging database");
    product = { ...healthy, stock: healthy.stock ?? 0 };

    const { data: low } = await supabaseAdmin
      .from("products")
      .select("id, name, stock")
      .eq("is_active", true)
      .gt("stock", 0)
      .lte("stock", 5)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    lowStock = low ? { id: low.id, name: low.name, stock: low.stock ?? 0 } : product;
  });

  afterAll(async () => {
    for (const id of createdOrderIds) {
      await destructive("cleanup order_items", () =>
        supabaseAdmin.from("order_items").delete().eq("order_id", id),
      );
      await destructive("cleanup orders", () => supabaseAdmin.from("orders").delete().eq("id", id));
    }
    if (product) {
      await destructive("restore product stock", () =>
        supabaseAdmin.from("products").update({ stock: product.stock }).eq("id", product.id),
      );
    }
  });

  it("creates an order and prices it from the database", async () => {
    const key = crypto.randomUUID();
    const result = await createOrder(baseInput({ idempotencyKey: key }) as never);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.total).toBe(product.price);
    expect(result.discount).toBe(0);

    const { data: rows } = await supabaseAdmin
      .from("orders")
      .select("id, idempotency_key, total")
      .eq("idempotency_key", key);
    expect(rows).toHaveLength(1);
    expect(rows?.[0]?.total).toBe(product.price);
    if (rows?.[0]) createdOrderIds.push(rows[0].id);
    expect(await stockOf(product.id)).toBe(product.stock - 1);
  });

  it("returns the same order for a retried submission with the same idempotency key", async () => {
    const key = crypto.randomUUID();
    const before = await stockOf(product.id);

    const first = await createOrder(baseInput({ idempotencyKey: key }) as never);
    const second = await createOrder(baseInput({ idempotencyKey: key }) as never);
    expect(first.ok).toBe(true);
    expect(second).toEqual(first);

    const { data: rows } = await supabaseAdmin
      .from("orders")
      .select("id")
      .eq("idempotency_key", key);
    expect(rows).toHaveLength(1);
    if (rows?.[0]) createdOrderIds.push(rows[0].id);
    // Stock is decremented exactly once, not twice.
    expect(await stockOf(product.id)).toBe(before - 1);
  });

  it("rejects an unknown product without creating an order", async () => {
    const key = crypto.randomUUID();
    const result = await createOrder(
      baseInput({ idempotencyKey: key, items: [{ productId: crypto.randomUUID(), quantity: 1 }] }) as never,
    );
    expect(result.ok).toBe(false);
    const { data } = await supabaseAdmin.from("orders").select("id").eq("idempotency_key", key);
    expect(data ?? []).toHaveLength(0);
  });

  it("rejects an unknown coupon and accepts a valid one", async () => {
    const bad = await createOrder(baseInput({ couponCode: "NOPE-NOT-REAL" }) as never);
    expect(bad.ok).toBe(false);

    // Use a valid seeded coupon only if the cart meets its minimum.
    const { data: coupon } = await supabaseAdmin
      .from("coupons")
      .select("code, min_order_amount, discount_type, discount_value, is_active, max_uses, used_count, expires_at")
      .eq("is_active", true)
      .order("min_order_amount", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!coupon || product.price < coupon.min_order_amount) return;
    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) return;
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()) return;

    const key = crypto.randomUUID();
    const good = await createOrder(baseInput({ couponCode: coupon.code, idempotencyKey: key }) as never);
    expect(good.ok).toBe(true);
    if (!good.ok) return;
    const expectedDiscount =
      coupon.discount_type === "percent"
        ? Math.min(Math.round((product.price * coupon.discount_value) / 100), product.price)
        : Math.min(coupon.discount_value, product.price);
    expect(good.discount).toBe(expectedDiscount);
    expect(good.total).toBe(product.price - expectedDiscount);

    const { data: rows } = await supabaseAdmin.from("orders").select("id").eq("idempotency_key", key);
    if (rows?.[0]) createdOrderIds.push(rows[0].id);
    await destructive("restore coupon used_count", () =>
      supabaseAdmin.from("coupons").update({ used_count: coupon.used_count }).eq("code", coupon.code),
    );
  });

  it("fails cleanly when the requested quantity exceeds stock", async () => {
    const key = crypto.randomUUID();
    const before = await stockOf(lowStock.id);
    const result = await createOrder(
      baseInput({ idempotencyKey: key, items: [{ productId: lowStock.id, quantity: before + 1 }] }) as never,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/out of stock/i);

    // No order or items are left behind after the rollback.
    const { data } = await supabaseAdmin.from("orders").select("id").eq("idempotency_key", key);
    expect(data ?? []).toHaveLength(0);
    expect(await stockOf(lowStock.id)).toBe(before);
  });

  it("reads active products with price and stock for the checkout catalog", async () => {
    const { data, error } = await supabaseAdmin
      .from("products")
      .select("id, name, price, stock, is_active")
      .eq("is_active", true)
      .order("created_at", { ascending: true });
    expect(error).toBeNull();
    expect((data ?? []).length).toBeGreaterThan(0);
    const found = (data ?? []).find((p) => p.id === product.id);
    expect(found).toBeDefined();
    expect(found?.price).toBe(product.price);
  });

  it("persists checkout order items and initial status history", async () => {
    const key = crypto.randomUUID();
    const stockBefore = await stockOf(product.id);
    const result = await createOrder(baseInput({ idempotencyKey: key }) as never);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const { data: rows } = await supabaseAdmin
      .from("orders")
      .select("id, status, customer_name, customer_phone")
      .eq("idempotency_key", key);
    expect(rows).toHaveLength(1);
    const order = rows?.[0];
    if (!order) return;
    createdOrderIds.push(order.id);
    expect(order.status).toBe("pending");
    expect(order.customer_name).toBe("Integration Test");

    const { data: items } = await supabaseAdmin
      .from("order_items")
      .select("product_id, quantity, unit_price")
      .eq("order_id", order.id);
    expect(items).toHaveLength(1);
    expect(items?.[0]?.product_id).toBe(product.id);
    expect(items?.[0]?.quantity).toBe(1);

    const { data: history } = await supabaseAdmin
      .from("order_status_history")
      .select("status")
      .eq("order_id", order.id);
    expect((history ?? []).map((h) => h.status)).toContain("pending");

    expect(await stockOf(product.id)).toBe(stockBefore - 1);
  });

  it("supports admin order status updates and records status history", async () => {
    const key = crypto.randomUUID();
    const result = await createOrder(baseInput({ idempotencyKey: key }) as never);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { data: rows } = await supabaseAdmin.from("orders").select("id").eq("idempotency_key", key);
    const orderId = rows?.[0]?.id;
    if (!orderId) return;
    createdOrderIds.push(orderId);

    const { updateOrderStatus } = await import("@/lib/admin.server");
    await destructive("admin status update", () => updateOrderStatus(orderId, "confirmed"));

    const { data: updated } = await supabaseAdmin
      .from("orders")
      .select("status")
      .eq("id", orderId)
      .single();
    expect(updated?.status).toBe("confirmed");

    const { data: history } = await supabaseAdmin
      .from("order_status_history")
      .select("status")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });
    expect((history ?? []).map((h) => h.status)).toEqual(["pending", "confirmed"]);
  });
});

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { checkCoupon, type AppliedCoupon } from "./coupons.server";
import { sendOwnerEmail } from "./email.server";
import { buildOrderEmailText, computeOrderTotal, type OrderInput } from "./order-rules";
import { logError } from "./logger.server";

export type PlaceOrderResult =
  | { ok: true; orderNumber: number; total: number; discount: number }
  | { ok: false; error: string };

/** Returns the original result when a submission with this idempotency key already succeeded. */
async function findOrderByKey(key: string): Promise<PlaceOrderResult | null> {
  const { data } = await supabaseAdmin
    .from("orders")
    .select("order_number, total, discount")
    .eq("idempotency_key", key)
    .maybeSingle();
  if (!data) return null;
  return { ok: true, orderNumber: data.order_number, total: data.total, discount: data.discount };
}

export async function createOrder(input: OrderInput): Promise<PlaceOrderResult> {
  const idempotencyKey = input.idempotencyKey ?? null;
  if (idempotencyKey) {
    const existing = await findOrderByKey(idempotencyKey);
    if (existing) return existing;
  }

  // Merge duplicate lines, then price everything from the database, never from the browser.
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }

  const { data: products, error: productsError } = await supabaseAdmin
    .from("products")
    .select("id, name, price")
    .eq("is_active", true)
    .in("id", [...quantities.keys()]);

  if (productsError) {
    logError("createOrder: product lookup failed", { error: productsError });
    return { ok: false, error: "We couldn't place your order. Please try again." };
  }
  if (products.length !== quantities.size) {
    return {
      ok: false,
      error: "Some perfumes in your cart are no longer available. Please review your cart.",
    };
  }

  const lines = products.map((p) => ({
    product_id: p.id,
    product_name: p.name,
    unit_price: p.price,
    quantity: quantities.get(p.id) ?? 1,
  }));
  const subtotal = computeOrderTotal(lines.map((l) => ({ price: l.unit_price, quantity: l.quantity })));

  // Revalidate the coupon on the server against the live cart total and coupon usage.
  let coupon: AppliedCoupon | null = null;
  let discount = 0;
  if (input.couponCode) {
    const checked = await checkCoupon(input.couponCode, subtotal);
    if (!checked.ok) return checked;
    coupon = checked.coupon;
    discount = coupon.discount;
  }
  const total = Math.max(0, subtotal - discount);

  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .insert({
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      customer_address: input.customerAddress,
      total,
      discount,
      ...(coupon ? { coupon_code: coupon.code } : {}),
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
    })
    .select("id, order_number")
    .single();

  if (orderError) {
    // A concurrent retry with the same key won the race; return its order.
    if (idempotencyKey && orderError.code === "23505") {
      const existing = await findOrderByKey(idempotencyKey);
      if (existing) return existing;
    }
    logError("createOrder: order insert failed", { error: orderError });
    return { ok: false, error: "We couldn't place your order. Please try again." };
  }

  const { error: itemsError } = await supabaseAdmin
    .from("order_items")
    .insert(lines.map((l) => ({ ...l, order_id: order.id })));

  if (itemsError) {
    logError("createOrder: items insert failed", { error: itemsError });
    await supabaseAdmin.from("orders").delete().eq("id", order.id);
    return { ok: false, error: "We couldn't place your order. Please try again." };
  }

  // Decrement tracked stock. If a tracked perfume can't cover the quantity, roll back.
  const { error: effectsError } = await supabaseAdmin.rpc("apply_order_effects", {
    _order_id: order.id,
    _coupon_id: coupon?.id ?? null,
  });
  if (effectsError) {
    logError("createOrder: stock effects failed", { error: effectsError });
    await supabaseAdmin.from("orders").delete().eq("id", order.id);
    return {
      ok: false,
      error: "Some perfumes in your cart just went out of stock. Please review your cart.",
    };
  }

  // Public social proof and low-stock displays depend on orders and stock.
  const { invalidateCache } = await import("./cache.server");
  invalidateCache("orders", "products");

  // Tell the shop owner about the order. A filled trap field marks a bot: stored, not emailed.
  // sendOwnerEmail never throws, and the shopper's answer does not depend on it.
  if (!input.trap) {
    await sendOwnerEmail({
      subject: `New order #${order.order_number} - Alyara Perfumes`,
      text: buildOrderEmailText({
        orderNumber: order.order_number,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        customerAddress: input.customerAddress,
        lines,
        total,
        discount,
        ...(coupon ? { couponCode: coupon.code } : {}),
      }),
      idempotencyKey: `order-${order.id}`,
    });
  }

  return { ok: true, orderNumber: order.order_number, total, discount };
}

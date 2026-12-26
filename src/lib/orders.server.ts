import { notifyOwner } from "@lovable.dev/email-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { buildOrderEmailText, computeOrderTotal, type OrderInput } from "./order-rules";

export type PlaceOrderResult =
  | { ok: true; orderNumber: number; total: number }
  | { ok: false; error: string };

export async function createOrder(input: OrderInput): Promise<PlaceOrderResult> {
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
    console.error("createOrder: product lookup failed", productsError);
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
  const total = computeOrderTotal(lines.map((l) => ({ price: l.unit_price, quantity: l.quantity })));

  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .insert({
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      customer_address: input.customerAddress,
      total,
    })
    .select("id, order_number")
    .single();

  if (orderError) {
    console.error("createOrder: order insert failed", orderError);
    return { ok: false, error: "We couldn't place your order. Please try again." };
  }

  const { error: itemsError } = await supabaseAdmin
    .from("order_items")
    .insert(lines.map((l) => ({ ...l, order_id: order.id })));

  if (itemsError) {
    console.error("createOrder: items insert failed", itemsError);
    await supabaseAdmin.from("orders").delete().eq("id", order.id);
    return { ok: false, error: "We couldn't place your order. Please try again." };
  }

  // Tell the shop owner about the order. A filled trap field marks a bot: stored, not emailed.
  // notifyOwner never throws, and the shopper's answer does not depend on it.
  if (!input.trap) {
    const result = await notifyOwner(
      {
        subject: `New order #${order.order_number} - Alyara Perfumes`,
        text: buildOrderEmailText({
          orderNumber: order.order_number,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          customerAddress: input.customerAddress,
          lines,
          total,
        }),
      },
      { apiKey: process.env["LOVABLE_API_KEY"], idempotencyKey: `order-${order.id}` },
    );
    console.log("owner notification", JSON.stringify(result));
  }

  return { ok: true, orderNumber: order.order_number, total };
}

import { z } from "zod";

export const PHONE_PATTERN = /^[0-9+\-\s]{10,15}$/;

export const orderInputSchema = z.object({
  customerName: z.string().trim().min(2, "Please enter your full name").max(100),
  customerPhone: z.string().trim().regex(PHONE_PATTERN, "Please enter a valid phone number"),
  customerAddress: z.string().trim().min(5, "Please enter your complete address").max(500),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1, "Your cart is empty")
    .max(50),
  // Optional coupon code applied at checkout; validated against the database server-side.
  couponCode: z.string().trim().max(30).optional(),
  // Client-generated key so a retried submission returns the original order.
  idempotencyKey: z.string().uuid().optional(),
  // Hidden checkout field that a person leaves empty; a filled one marks a bot.
  trap: z.string().max(200).optional(),
});

export type OrderInput = z.infer<typeof orderInputSchema>;

export interface PricedLine {
  price: number;
  quantity: number;
}

/** Order total in Rs.: each perfume's price times its quantity, added up. */
export function computeOrderTotal(lines: readonly PricedLine[]): number {
  return lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
}

export interface OrderEmailInput {
  orderNumber: number;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  lines: readonly { product_name: string; unit_price: number; quantity: number }[];
  total: number;
  discount?: number;
  couponCode?: string | null;
}

/** Plain-text body of the "new order" email to the shop owner. */
export function buildOrderEmailText(o: OrderEmailInput): string {
  const rs = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;
  return [
    `Order #${o.orderNumber}`,
    "",
    `Customer: ${o.customerName}`,
    `Phone: ${o.customerPhone}`,
    `Address: ${o.customerAddress}`,
    "",
    "Items:",
    ...o.lines.map((l) => `- ${l.quantity} x ${l.product_name} (${rs(l.unit_price)} each)`),
    "",
    ...(o.discount && o.discount > 0
      ? [`Discount${o.couponCode ? ` (${o.couponCode})` : ""}: -${rs(o.discount)}`, ""]
      : []),
    `Total: ${rs(o.total)}`,
    "Payment: Cash on Delivery",
  ].join("\n");
}

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isOrderStatus(value: unknown): value is OrderStatus {
  return ORDER_STATUSES.some((s) => s === value);
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Processing",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUSES = ["unpaid", "paid", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return PAYMENT_STATUSES.some((s) => s === value);
}

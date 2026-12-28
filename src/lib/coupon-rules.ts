// Shared coupon rules, safe on both client and server.

export const COUPON_CODE_PATTERN = /^[A-Z0-9_-]{3,30}$/;

export function normalizeCouponCode(code: string): string {
  return code.trim().toUpperCase();
}

export interface CouponLike {
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_amount: number;
}

export interface AppliedCoupon extends CouponLike {
  id: string;
  code: string;
  discount: number;
  description: string;
}

/** Discount in Rs. for a coupon against the given subtotal; 0 if ineligible. */
export function computeCouponDiscount(coupon: CouponLike, subtotal: number): number {
  if (subtotal <= 0 || subtotal < coupon.min_order_amount) return 0;
  const raw =
    coupon.discount_type === "percent"
      ? Math.round((subtotal * coupon.discount_value) / 100)
      : coupon.discount_value;
  return Math.min(subtotal, Math.max(0, raw));
}

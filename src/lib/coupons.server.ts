import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  COUPON_CODE_PATTERN,
  computeCouponDiscount,
  normalizeCouponCode,
  type AppliedCoupon,
  type CouponLike,
} from "./coupon-rules";
import { logError } from "./logger.server";

export type { AppliedCoupon };

export type CouponCheckResult =
  | { ok: true; coupon: AppliedCoupon }
  | { ok: false; error: string };

/** Validate a shopper's coupon against the database and compute its discount. */
export async function checkCoupon(rawCode: string, subtotal: number): Promise<CouponCheckResult> {
  const code = normalizeCouponCode(rawCode);
  if (!COUPON_CODE_PATTERN.test(code)) {
    return { ok: false, error: "Enter a valid coupon code." };
  }

  const { data, error } = await supabaseAdmin
    .from("coupons")
    .select("*")
    .eq("code", code)
    .maybeSingle();

  if (error) {
    logError("checkCoupon: lookup failed", { error: error });
    return { ok: false, error: "Could not check the coupon right now. Please try again." };
  }
  if (!data || !data.is_active) {
    return { ok: false, error: "That coupon code isn't valid." };
  }
  if (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: "This coupon has expired." };
  }
  if (data.max_uses !== null && data.used_count >= data.max_uses) {
    return { ok: false, error: "This coupon has reached its usage limit." };
  }
  if (subtotal < data.min_order_amount) {
    return {
      ok: false,
      error: `This coupon needs a minimum order of Rs. ${data.min_order_amount.toLocaleString("en-US")}.`,
    };
  }

  const discount = computeCouponDiscount(data as CouponLike, subtotal);
  if (discount <= 0) {
    return { ok: false, error: "This coupon doesn't apply to your order." };
  }

  return {
    ok: true,
    coupon: {
      id: data.id,
      code: data.code,
      discount_type: data.discount_type as "percent" | "fixed",
      discount_value: data.discount_value,
      min_order_amount: data.min_order_amount,
      discount,
      description:
        data.discount_type === "percent"
          ? `${data.discount_value}% off`
          : `Rs. ${data.discount_value.toLocaleString("en-US")} off`,
    },
  };
}

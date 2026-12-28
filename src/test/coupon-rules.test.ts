import { describe, expect, it } from "vitest";
import { computeCouponDiscount, normalizeCouponCode } from "@/lib/coupon-rules";

const percent = { discount_type: "percent" as const, discount_value: 10, min_order_amount: 1500 };
const fixed = { discount_type: "fixed" as const, discount_value: 200, min_order_amount: 2500 };

describe("coupon rules", () => {
  it("normalises coupon codes to uppercase", () => {
    expect(normalizeCouponCode("  welcome10 ")).toBe("WELCOME10");
  });

  it("computes percent discounts rounded to whole rupees", () => {
    expect(computeCouponDiscount(percent, 2000)).toBe(200);
    expect(computeCouponDiscount(percent, 1555)).toBe(156);
  });

  it("computes fixed discounts capped at the subtotal", () => {
    expect(computeCouponDiscount(fixed, 3000)).toBe(200);
    expect(computeCouponDiscount(fixed, 100)).toBe(0);
  });

  it("gives no discount below the minimum order", () => {
    expect(computeCouponDiscount(percent, 1499)).toBe(0);
    expect(computeCouponDiscount(fixed, 2499)).toBe(0);
  });
});

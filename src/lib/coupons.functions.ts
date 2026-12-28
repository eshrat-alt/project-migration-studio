import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rateLimit } from "./rate-limit";

const inputSchema = z.object({
  code: z.string().trim().min(1).max(30),
  subtotal: z.number().finite().nonnegative(),
});

// Public: shoppers check a coupon code before placing an order.
export const validateCoupon = createServerFn({ method: "POST" })
  .middleware([rateLimit("coupon_check", 30, 5 * 60_000)])
  .validator((d) => inputSchema.parse(d))
  .handler(async ({ data }) => {
    const { checkCoupon } = await import("./coupons.server");
    return checkCoupon(data.code, data.subtotal);
  });

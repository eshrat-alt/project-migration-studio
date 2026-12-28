import { createServerFn } from "@tanstack/react-start";
import { orderInputSchema } from "./order-rules";
import { rateLimit } from "./rate-limit";

// Public: shoppers place Cash on Delivery orders without an account.
export const placeOrder = createServerFn({ method: "POST" })
  .middleware([rateLimit("place_order", 8, 10 * 60_000)])
  .inputValidator((d) => orderInputSchema.parse(d))
  .handler(async ({ data }) => {
    const { createOrder } = await import("./orders.server");
    return createOrder(data);
  });

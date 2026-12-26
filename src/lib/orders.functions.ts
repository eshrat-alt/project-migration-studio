import { createServerFn } from "@tanstack/react-start";
import { orderInputSchema } from "./order-rules";

// Public: shoppers place Cash on Delivery orders without an account.
export const placeOrder = createServerFn({ method: "POST" })
  .inputValidator((d) => orderInputSchema.parse(d))
  .handler(async ({ data }) => {
    const { createOrder } = await import("./orders.server");
    return createOrder(data);
  });

import { describe, expect, it } from "vitest";
import { buildOrderEmailText, computeOrderTotal, orderInputSchema } from "@/lib/order-rules";

const item = { productId: "3f2b0c1e-6a4d-4c8e-9b1a-2d3e4f5a6b7c", quantity: 1 };
const customer = {
  customerName: "Ayesha Khan",
  customerPhone: "0300 1234567",
  customerAddress: "House 12, Street 4, Karachi",
};

describe("order rules", () => {
  it("totals each perfume's price times its quantity", () => {
    expect(
      computeOrderTotal([
        { price: 2500, quantity: 2 },
        { price: 3000, quantity: 1 },
      ]),
    ).toBe(8000);
  });

  it("refuses an order with an empty cart", () => {
    expect(orderInputSchema.safeParse({ ...customer, items: [] }).success).toBe(false);
  });

  it("accepts a phone number of 10 to 15 digits, spaces, + or -", () => {
    expect(orderInputSchema.safeParse({ ...customer, items: [item] }).success).toBe(true);
    expect(
      orderInputSchema.safeParse({ ...customer, customerPhone: "12345", items: [item] }).success,
    ).toBe(false);
    expect(
      orderInputSchema.safeParse({ ...customer, customerPhone: "abc1234567890", items: [item] }).success,
    ).toBe(false);
  });

  it("lists the customer, each perfume and the total in the owner's order email", () => {
    const text = buildOrderEmailText({
      orderNumber: 1001,
      customerName: "Ayesha Khan",
      customerPhone: "0300 1234567",
      customerAddress: "House 12, Street 4, Karachi",
      lines: [{ product_name: "Oud Noir", unit_price: 2500, quantity: 2 }],
      total: 5000,
    });
    expect(text).toContain("Order #1001");
    expect(text).toContain("Phone: 0300 1234567");
    expect(text).toContain("- 2 x Oud Noir (Rs. 2,500 each)");
    expect(text).toContain("Total: Rs. 5,000");
  });
});

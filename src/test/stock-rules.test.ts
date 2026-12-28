import { describe, expect, it } from "vitest";
import { maxOrderQuantity, stockStatus } from "@/lib/stock";

describe("stock rules", () => {
  it("treats untracked stock as available", () => {
    expect(stockStatus(null)).toEqual({ text: "In stock", tone: "in", available: null });
    expect(maxOrderQuantity(null)).toBe(99);
  });

  it("flags out-of-stock and low-stock products", () => {
    expect(stockStatus(0).tone).toBe("out");
    expect(stockStatus(3).text).toBe("Only 3 left");
    expect(stockStatus(5).tone).toBe("low");
  });

  it("caps the order quantity at available stock", () => {
    expect(maxOrderQuantity(3)).toBe(3);
    expect(maxOrderQuantity(0)).toBe(0);
    expect(maxOrderQuantity(20)).toBe(20);
  });
});

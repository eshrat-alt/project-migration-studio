import { describe, expect, it } from "vitest";
import { listProducts } from "@/lib/product-list";

const perfume = (name: string, category: string, price: number) => ({
  id: name,
  name,
  description: "",
  category,
  price,
  image_url: null,
  stock: null,
});
const products = [perfume("ODEN", "unisex", 1550), perfume("A-Y", "men", 1750), perfume("WAVE", "unisex", 1600)];
const names = (options: Parameters<typeof listProducts>[1]) => listProducts(products, options).map((p) => p.name);

describe("shop list", () => {
  it("shows only the chosen category", () => {
    expect(names({ category: "unisex" })).toEqual(["ODEN", "WAVE"]);
  });

  it("finds perfumes by part of the name, in any letter case", () => {
    expect(names({ q: " wav" })).toEqual(["WAVE"]);
  });

  it("sorts by price in both directions", () => {
    expect(names({ sort: "price-asc" })).toEqual(["ODEN", "WAVE", "A-Y"]);
    expect(names({ sort: "price-desc" })).toEqual(["A-Y", "WAVE", "ODEN"]);
  });
});

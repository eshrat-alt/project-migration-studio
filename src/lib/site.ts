export const SHOP_NAME = "Alyara Perfumes";

// Digits only, with country code and no "+", e.g. "923001234567".
export const WHATSAPP_NUMBER = "923472383327";

// The same number as people write it locally.
export const WHATSAPP_DISPLAY = "0347 2383327";

export const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}`;

export function formatRs(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-US")}`;
}

export const CATEGORIES = [
  { value: "men", label: "Men", text: "Bold, masculine scents with lasting presence." },
  { value: "women", label: "Women", text: "Fresh, floral scents for every day." },
  { value: "unisex", label: "Unisex", text: "Easy to share, easy to wear, for anyone." },
] as const;

export type Category = (typeof CATEGORIES)[number]["value"];

export function isCategory(value: unknown): value is Category {
  return CATEGORIES.some((c) => c.value === value);
}

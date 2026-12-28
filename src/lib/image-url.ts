// Product images are served exclusively from our own storage route.
const PRODUCT_IMAGE_URL = /^\/api\/public\/product-image\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\.(?:jpg|png|webp))?$/i;

export function isProductImageUrl(value: unknown): boolean {
  return typeof value === "string" && PRODUCT_IMAGE_URL.test(value);
}

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { detectImageType, MAX_IMAGE_BYTES } from "./image-link-rules";
import { logError } from "./logger.server";

export const PRODUCT_IMAGE_BUCKET = "product-images";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

// Validates the actual file bytes (not the client-supplied MIME type) and size,
// then stores under a generated UUID name in the private product-images bucket.
export async function storeProductImage(file: File): Promise<{ url: string }> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error("The picture must be smaller than 5 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = detectImageType(bytes);
  const ext = detected ? EXTENSIONS[detected] : undefined;
  if (!detected || !ext) throw new Error("Please choose a valid JPG, PNG or WebP picture");
  const id = crypto.randomUUID();
  const name = `${id}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(name, bytes, { contentType: detected, upsert: false });
  if (error) {
    logError("storeProductImage failed", { error: error });
    throw new Error("Upload failed");
  }
  return { url: `/api/public/product-image/${id}` };
}

// Copies a picture from another website into the shop's own storage, so it keeps showing
// even if the original post is deleted.
export async function storeProductImageFromLink(
  link: string,
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const { fetchImageFromLink } = await import("./image-link.server");
  const fetched = await fetchImageFromLink(link);
  if (!fetched.ok) return fetched;
  const stored = await storeProductImage(new File([fetched.bytes], "from-link", { type: fetched.type }));
  return { ok: true, url: stored.url };
}

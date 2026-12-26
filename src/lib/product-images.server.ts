import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const PRODUCT_IMAGE_BUCKET = "product-images";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function storeProductImage(file: File): Promise<{ url: string }> {
  const ext = EXTENSIONS[file.type];
  if (!ext) throw new Error("Unsupported image type");
  const name = `${crypto.randomUUID()}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(name, file, { contentType: file.type, upsert: false });
  if (error) {
    console.error("storeProductImage failed", error);
    throw new Error("Upload failed");
  }
  return { url: `/api/public/product-image/${name}` };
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

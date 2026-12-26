import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

// Admin only: stores a product picture and returns the address the shop shows it from.
export const uploadProductImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    if (!(d instanceof FormData)) throw new Error("Expected a file upload");
    const file = d.get("file");
    if (!(file instanceof File)) throw new Error("No file provided");
    if (!ALLOWED.includes(file.type)) throw new Error("Please choose a JPG, PNG or WebP picture");
    if (file.size > MAX_BYTES) throw new Error("The picture must be smaller than 5 MB");
    return { file };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Forbidden");
    const { storeProductImage } = await import("./product-images.server");
    return storeProductImage(data.file);
  });

// Admin only: fetches a picture from a web link (a direct picture or a post that shares one).
export const importProductImageFromLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ link: z.string().trim().min(8).max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Forbidden");
    const { storeProductImageFromLink } = await import("./product-images.server");
    return storeProductImageFromLink(data.link);
  });

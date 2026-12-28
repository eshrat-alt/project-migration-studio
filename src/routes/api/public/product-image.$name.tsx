import { createFileRoute } from "@tanstack/react-router";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NAME_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const EXTENSIONS = [".jpg", ".png", ".webp"];

// Public on purpose: product pictures are shown to every shopper. Only serves files from the
// product pictures bucket, by exact generated name. Accepts the bare id (preferred) or id.ext.
export const Route = createFileRoute("/api/public/product-image/$name")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const name = params.name;
        const bare = UUID_PATTERN.test(name);
        if (!bare && !NAME_PATTERN.test(name)) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const bucket = supabaseAdmin.storage.from("product-images");
        const candidates = bare ? EXTENSIONS.map((ext) => name + ext) : [name];
        for (const key of candidates) {
          const { data, error } = await bucket.download(key);
          if (!error && data) {
            return new Response(data.stream(), {
              headers: {
                "content-type": data.type || "application/octet-stream",
                "cache-control": "public, max-age=31536000, immutable",
              },
            });
          }
        }
        return new Response("Not found", { status: 404 });
      },
    },
  },
});

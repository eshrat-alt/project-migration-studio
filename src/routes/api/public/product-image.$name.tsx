import { createFileRoute } from "@tanstack/react-router";

const NAME_PATTERN = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

// Public on purpose: product pictures are shown to every shopper. Only serves files from the
// product pictures bucket, by exact generated name.
export const Route = createFileRoute("/api/public/product-image/$name")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!NAME_PATTERN.test(params.name)) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.storage.from("product-images").download(params.name);
        if (error || !data) return new Response("Not found", { status: 404 });
        return new Response(data.stream(), {
          headers: {
            "content-type": data.type || "application/octet-stream",
            "cache-control": "public, max-age=31536000, immutable",
          },
        });
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";

const startedAt = Date.now();

// Public health check for uptime monitors / load balancer readiness.
// Reveals no secrets or business data; reports DB connectivity only.
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        let db = "ok";
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin
            .from("store_settings")
            .select("id")
            .eq("id", true)
            .maybeSingle();
          if (error) db = "error";
        } catch {
          db = "error";
        }
        const ok = db === "ok";
        return new Response(
          JSON.stringify({
            status: ok ? "ok" : "degraded",
            db,
            uptime_s: Math.round((Date.now() - startedAt) / 1000),
            timestamp: new Date().toISOString(),
          }),
          {
            status: ok ? 200 : 503,
            headers: {
              "content-type": "application/json; charset=utf-8",
              "cache-control": "no-store",
            },
          },
        );
      },
    },
  },
});

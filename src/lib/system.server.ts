// Admin-only operational diagnostics. Reads real in-process metrics and pings the DB.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cacheStats } from "./cache.server";
import { getLatencyStats } from "./metrics.server";

const startedAt = Date.now();

export async function getSystemHealth() {
  const dbStart = Date.now();
  let db: "ok" | "error" = "ok";
  try {
    const { error } = await supabaseAdmin
      .from("store_settings")
      .select("id")
      .eq("id", true)
      .maybeSingle();
    if (error) db = "error";
  } catch {
    db = "error";
  }
  return {
    status: db === "ok" ? "ok" : "degraded",
    db,
    dbPingMs: Date.now() - dbStart,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    latency: getLatencyStats(),
    cache: cacheStats(),
    timestamp: new Date().toISOString(),
  };
}

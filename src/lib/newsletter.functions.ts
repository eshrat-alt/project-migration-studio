import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rateLimit } from "./rate-limit";

const subscribeSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(255),
  // Hidden honeypot for bots; left empty by people.
  trap: z.string().max(200).optional(),
});

// Public: shoppers subscribe to product/news updates without an account.
export const subscribeNewsletter = createServerFn({ method: "POST" })
  .middleware([rateLimit("newsletter", 8, 10 * 60_000)])
  .validator((d) => subscribeSchema.parse(d))
  .handler(async ({ data }) => {
    if (data.trap) return { ok: true as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.toLowerCase();
    const { error } = await supabaseAdmin
      .from("newsletter_subscribers")
      .upsert({ email }, { onConflict: "email", ignoreDuplicates: true });
    if (error) {
      const { logError } = await import("./logger.server");
      logError("subscribeNewsletter failed", { error });
      return { ok: false as const, error: "Could not subscribe right now. Please try again." };
    }
    return { ok: true as const };
  });

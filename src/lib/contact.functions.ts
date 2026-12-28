import { createServerFn } from "@tanstack/react-start";
import { contactInputSchema } from "./contact-rules";
import { rateLimit } from "./rate-limit";

// Public: anyone can write to the shop without an account.
export const sendContactMessage = createServerFn({ method: "POST" })
  .middleware([rateLimit("contact", 6, 10 * 60_000)])
  .inputValidator((d) => contactInputSchema.parse(d))
  .handler(async ({ data }) => {
    const { saveContactMessage } = await import("./contact.server");
    return saveContactMessage(data);
  });

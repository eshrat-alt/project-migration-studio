import { createServerFn } from "@tanstack/react-start";
import { contactInputSchema } from "./contact-rules";

// Public: anyone can write to the shop without an account.
export const sendContactMessage = createServerFn({ method: "POST" })
  .inputValidator((d) => contactInputSchema.parse(d))
  .handler(async ({ data }) => {
    const { saveContactMessage } = await import("./contact.server");
    return saveContactMessage(data);
  });

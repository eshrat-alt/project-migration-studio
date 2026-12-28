import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendOwnerEmail } from "./email.server";
import type { ContactInput } from "./contact-rules";
import { logError } from "./logger.server";

export async function saveContactMessage(input: ContactInput): Promise<{ ok: boolean }> {
  const id = crypto.randomUUID();
  const { error } = await supabaseAdmin.from("contact_messages").insert({
    id,
    name: input.name,
    email: input.email,
    phone: input.phone || null,
    message: input.message,
  });
  if (error) {
    logError("saveContactMessage: insert failed", { error: error });
    return { ok: false };
  }

  // A filled trap field marks a bot: stored, not emailed. sendOwnerEmail never throws, and the
  // visitor's answer does not depend on it.
  if (!input.trap) {
    await sendOwnerEmail({
      subject: "New contact message - Alyara Perfumes",
      text: [
        `Name: ${input.name}`,
        `Email: ${input.email}`,
        ...(input.phone ? [`Phone: ${input.phone}`] : []),
        "",
        input.message,
      ].join("\n"),
      replyTo: input.email,
      idempotencyKey: `contact-${id}`,
    });
  }
  return { ok: true };
}

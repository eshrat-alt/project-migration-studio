import { notifyOwner } from "@lovable.dev/email-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { ContactInput } from "./contact-rules";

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
    console.error("saveContactMessage: insert failed", error);
    return { ok: false };
  }

  // A filled trap field marks a bot: stored, not emailed. notifyOwner never throws, and the
  // visitor's answer does not depend on it.
  if (!input.trap) {
    await notifyOwner(
      {
        subject: "New contact message - Alyara Perfumes",
        text: [
          `Name: ${input.name}`,
          `Email: ${input.email}`,
          ...(input.phone ? [`Phone: ${input.phone}`] : []),
          "",
          input.message,
        ].join("\n"),
        replyTo: input.email,
      },
      { apiKey: process.env["LOVABLE_API_KEY"], idempotencyKey: `contact-${id}` },
    );
  }
  return { ok: true };
}

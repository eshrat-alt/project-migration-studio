import { describe, expect, it } from "vitest";
import { contactInputSchema } from "@/lib/contact-rules";

const message = { name: "Ayesha Khan", email: "ayesha@example.com", phone: "", message: "Is Wave in stock?" };

describe("contact form rules", () => {
  it("accepts a message without a phone number", () => {
    expect(contactInputSchema.safeParse(message).success).toBe(true);
  });

  it("refuses a message the shop could not answer or read", () => {
    expect(contactInputSchema.safeParse({ ...message, email: "ayesha" }).success).toBe(false);
    expect(contactInputSchema.safeParse({ ...message, message: "  " }).success).toBe(false);
  });
});

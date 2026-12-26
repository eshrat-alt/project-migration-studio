import { z } from "zod";
import { PHONE_PATTERN } from "./order-rules";

export const contactInputSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  email: z.string().trim().max(255).email("Please enter a valid email address"),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || PHONE_PATTERN.test(v), "Please enter a valid phone number"),
  message: z.string().trim().min(5, "Please write your message").max(2000, "Please keep it under 2,000 characters"),
  // Hidden field that a person leaves empty; a filled one marks a bot.
  trap: z.string().max(200).optional(),
});

export type ContactInput = z.infer<typeof contactInputSchema>;

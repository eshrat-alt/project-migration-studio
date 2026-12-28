import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { rateLimit } from "./rate-limit";

// Public social-proof reads (no auth): ratings, purchase counts and approved reviews.
export const socialProof = createServerFn({ method: "GET" }).handler(async () => {
  const { getSocialProof } = await import("./social.server");
  return getSocialProof();
});

export const productReviews = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ productId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { getProductReviews } = await import("./social.server");
    return getProductReviews(data.productId);
  });

export const homeReviews = createServerFn({ method: "GET" }).handler(async () => {
  const { getHomeReviews } = await import("./social.server");
  return getHomeReviews();
});

export const bestSellers = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ limit: z.number().int().min(1).max(12).default(4) }).parse(d ?? {}))
  .handler(async ({ data }) => {
    const { getBestSellers } = await import("./social.server");
    return getBestSellers(data.limit);
  });

// Public: a shopper submits a review. It is stored as pending until the shop approves it.
export const submitReview = createServerFn({ method: "POST" })
  .middleware([rateLimit("submit_review", 6, 10 * 60_000)])
  .inputValidator((d) =>
    z
      .object({
        productId: z.string().uuid(),
        reviewerName: z.string().trim().min(1, "Please enter your name").max(80),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(3, "Please write a short review").max(1000),
        trap: z.string().max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    // A filled honeypot field marks a bot: accept silently without storing.
    if (data.trap) return { ok: true };
    const { submitReview: submit } = await import("./social.server");
    return submit(data);
  });
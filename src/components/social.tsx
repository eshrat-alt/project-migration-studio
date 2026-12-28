import { useMutation, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { BadgeCheck, Banknote, MessageCircle, Star, Truck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { socialProof, submitReview } from "@/lib/social.functions";
import { cn } from "@/lib/utils";

export function Stars({ rating, className }: { rating: number; className?: string }) {
  const full = Math.round(rating);
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn("size-4", i <= full ? "fill-gold text-gold" : "text-muted-foreground/35")} />
      ))}
    </span>
  );
}

export function useSocialProof() {
  const { data } = useQuery({ queryKey: ["social-proof"], queryFn: () => socialProof(), staleTime: 60_000 });
  const map = new Map((data ?? []).map((s) => [s.productId, s]));
  return (productId: string) => map.get(productId) ?? { productId, unitsSold: 0, reviewCount: 0, avgRating: 0 };
}

const TRUST = [
  { icon: Banknote, title: "Cash on Delivery", text: "Pay only when it arrives" },
  { icon: BadgeCheck, title: "100% Authentic", text: "Genuine fragrances, sealed" },
  { icon: Truck, title: "Nationwide Delivery", text: "Fast shipping across Pakistan" },
  { icon: MessageCircle, title: "WhatsApp Support", text: "Real help before you buy" },
];

export function TrustBadges({ className }: { className?: string }) {
  return (
    <ul className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-4", className)}>
      {TRUST.map((t) => (
        <li key={t.title} className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold-deep">
            <t.icon className="size-5" strokeWidth={1.5} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">{t.title}</p>
            <p className="text-xs text-muted-foreground">{t.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export interface ReviewItem {
  id: string;
  reviewerName: string;
  rating: number;
  comment: string;
  createdAt: string;
  productName?: string;
}

export function ReviewCard({ review }: { review: ReviewItem }) {
  return (
    <figure className="flex h-full flex-col rounded-xl border bg-card p-5">
      <Stars rating={review.rating} />
      <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-foreground/90">“{review.comment}”</blockquote>
      <figcaption className="mt-4 border-t pt-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{review.reviewerName}</span>
        {review.productName ? ` · ${review.productName}` : ""} · {format(new Date(review.createdAt), "d MMM yyyy")}
      </figcaption>
    </figure>
  );
}

export function WriteReviewForm({ productId }: { productId: string }) {
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = useMutation({
    mutationFn: () => submitReview({ data: { productId, reviewerName: name.trim(), rating, comment: comment.trim(), trap } }),
    onSuccess: (res) => {
      if (!res.ok) return setError("Your review couldn't be sent. Please try again.");
      setDone(true);
      setName(""); setComment(""); setRating(5); setError(null);
      toast.success("Thank you! Your review will appear once approved.");
    },
    onError: () => setError("Your review couldn't be sent. Please try again."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 1) return setError("Please enter your name.");
    if (comment.trim().length < 3) return setError("Please write a short review.");
    submit.mutate();
  };

  if (done) {
    return (
      <div className="rounded-xl border bg-card p-6 text-center">
        <BadgeCheck className="mx-auto size-8 text-success" />
        <p className="mt-3 font-medium">Thanks for your review!</p>
        <p className="mt-1 text-sm text-muted-foreground">It will show on this page once the shop approves it.</p>
        <Button variant="outline" className="mt-4" onClick={() => setDone(false)}>Write another</Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="rounded-xl border bg-card p-6" noValidate>
      <h3 className="font-display text-2xl font-medium">Write a review</h3>
      <p className="mt-1 text-sm text-muted-foreground">Share your experience to help other shoppers.</p>
      <div className="mt-4 grid gap-4">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Your rating</span>
          <span className="flex gap-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i} star${i > 1 ? "s" : ""}`} className="transition-transform hover:scale-110">
                <Star className={cn("size-6", i <= rating ? "fill-gold text-gold" : "text-muted-foreground/35")} />
              </button>
            ))}
          </span>
        </div>
        <Input value={name} maxLength={80} placeholder="Your name" onChange={(e) => setName(e.target.value)} />
        <Textarea value={comment} maxLength={1000} placeholder="What did you think of this fragrance?" onChange={(e) => setComment(e.target.value)} />
        {/* Honeypot: hidden from people, bots fill it. */}
        <input type="text" value={trap} onChange={(e) => setTrap(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" disabled={submit.isPending} className="w-fit">{submit.isPending ? "Sending…" : "Submit review"}</Button>
      </div>
    </form>
  );
}
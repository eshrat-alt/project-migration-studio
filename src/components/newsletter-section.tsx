import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Reveal } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { subscribeNewsletter } from "@/lib/newsletter.functions";

export function NewsletterSection() {
  const subscribe = useServerFn(subscribeNewsletter);
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: subscribe,
    onSuccess: (result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(true);
      setEmail("");
      toast.success("You're on the list!");
    },
    onError: () => setError("Could not subscribe right now. Please try again."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate({ data: { email, trap } });
  };

  return (
    <section className="border-t bg-muted/50">
      <Reveal className="mx-auto max-w-2xl px-5 py-16 text-center md:py-20">
        <p className="eyebrow">The Alyara Letter</p>
        <h2 className="mt-3 font-display text-4xl font-medium md:text-5xl">
          New scents, first in your inbox
        </h2>
        <p className="mt-3 text-base text-muted-foreground">
          Be the first to hear about new releases, restocks and special offers. No spam, ever.
        </p>
        {done ? (
          <p className="mt-7 inline-flex items-center gap-2 text-success">
            <CheckCircle2 className="size-5" />
            Thank you for subscribing — you're on the list.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mx-auto mt-7 flex max-w-md flex-col gap-3 sm:flex-row" noValidate>
            <Input
              type="email"
              aria-label="Email address"
              autoComplete="email"
              placeholder="Your email address"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              className="h-12 flex-1 bg-background"
              required
            />
            <Button type="submit" size="cta" disabled={mutation.isPending} className="h-12 shrink-0 px-8">
              {mutation.isPending ? "Subscribing..." : "Subscribe"}
            </Button>
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label htmlFor="newsletter-company">Company website</label>
              <input
                id="newsletter-company"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={trap}
                onChange={(e) => setTrap(e.target.value)}
              />
            </div>
          </form>
        )}
        {error ? (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </Reveal>
    </section>
  );
}

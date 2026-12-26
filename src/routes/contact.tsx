import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Banknote, CheckCircle2, MessageCircle } from "lucide-react";
import { useState, type FormEvent } from "react";

import { PageHeader } from "@/components/page-header";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { contactInputSchema } from "@/lib/contact-rules";
import { sendContactMessage } from "@/lib/contact.functions";
import { WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/site";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact Us | Alyara Perfumes" },
      {
        name: "description",
        content: "Questions about a perfume or an order? Message Alyara Perfumes on WhatsApp or send us a note.",
      },
      { property: "og:title", content: "Contact Us | Alyara Perfumes" },
      { property: "og:description", content: "Message Alyara Perfumes on WhatsApp or send us a note." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Contact,
});

const EMPTY = { name: "", email: "", phone: "", message: "", trap: "" };
const SEND_ERROR = "We couldn't send your message. Please try again, or write to us on WhatsApp.";

function Contact() {
  const send = useServerFn(sendContactMessage);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: send,
    onSuccess: (result) => {
      if (!result.ok) {
        setError(SEND_ERROR);
        return;
      }
      setSentTo(form.name.trim());
      setForm(EMPTY);
    },
    onError: () => setError(SEND_ERROR),
  });

  const set = (field: keyof typeof EMPTY) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setForm((f) => ({ ...f, [field]: value }));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mutation.isPending) return;
    setError(null);
    const parsed = contactInputSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your details.");
      return;
    }
    mutation.mutate({ data: parsed.data });
  };

  return (
    <SiteShell>
      <PageHeader crumb="Contact" title="Contact Us" intro="Have questions? Get in touch with us." />

      <div className="mx-auto grid max-w-7xl gap-12 px-5 py-12 md:py-20 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
        <div className="animate-rise-in">
          <h2 className="text-4xl font-medium">Talk to us directly</h2>
          <ul className="mt-8 divide-y border-y">
            <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-5 py-6">
              <MessageCircle className="mt-1 size-6 text-gold-deep" strokeWidth={1.25} />
              <div>
                <h3 className="text-2xl font-medium">WhatsApp</h3>
                <p className="mt-1 text-muted-foreground">Ask about a scent or an order you've placed.</p>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-lg text-gold-deep underline underline-offset-4 transition-colors hover:text-foreground"
                >
                  {WHATSAPP_DISPLAY}
                </a>
              </div>
            </li>
            <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-5 py-6">
              <Banknote className="mt-1 size-6 text-gold-deep" strokeWidth={1.25} />
              <div>
                <h3 className="text-2xl font-medium">Ready to order?</h3>
                <p className="mt-1 text-muted-foreground">Order online and pay with Cash on Delivery.</p>
                <Link
                  to="/shop"
                  className="mt-3 inline-block text-lg text-gold-deep underline underline-offset-4 transition-colors hover:text-foreground"
                >
                  Visit the shop
                </Link>
              </div>
            </li>
          </ul>
        </div>

        <div className="bg-card p-6 sm:p-10">
          {sentTo !== null ? (
            <div role="status" className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-12 text-success" strokeWidth={1.25} />
              <h2 className="mt-5 text-4xl font-medium">Thank you, {sentTo}!</h2>
              <p className="mt-3 text-lg text-muted-foreground">We've received your message.</p>
              <Button variant="outline" className="mt-8 h-11 bg-transparent px-6" onClick={() => setSentTo(null)}>
                Send another message
              </Button>
            </div>
          ) : (
            <form onSubmit={onSubmit} noValidate className="space-y-5">
              <h2 className="text-4xl font-medium">Send us a message</h2>
              <div className="space-y-2">
                <Label htmlFor="contact-name">Your name</Label>
                <Input id="contact-name" autoComplete="name" value={form.name} onChange={set("name")} className="h-11" />
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="contact-email">Email</Label>
                  <Input
                    id="contact-email"
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={set("email")}
                    className="h-11"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact-phone">Phone (optional)</Label>
                  <Input
                    id="contact-phone"
                    type="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={set("phone")}
                    className="h-11"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="contact-message">Message</Label>
                <Textarea id="contact-message" value={form.message} onChange={set("message")} className="min-h-36" />
              </div>
              {/* Hidden from people; bots that fill it get no owner email */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label htmlFor="company-website">Company website</label>
                <input
                  id="company-website"
                  name="company-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.trap}
                  onChange={set("trap")}
                />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Button type="submit" size="cta" className="w-full sm:w-auto" disabled={mutation.isPending}>
                {mutation.isPending ? "Sending..." : "Send Message"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </SiteShell>
  );
}

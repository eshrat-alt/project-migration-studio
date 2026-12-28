import { Link } from "@tanstack/react-router";

import { Reveal } from "@/components/reveal";
import { Button } from "@/components/ui/button";
import { whatsappUrl } from "@/lib/site";

/** Closing invitation to ask the shop for help. */
export function HelpBand() {
  return (
    <section className="border-t bg-accent/60">
      <Reveal className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-14 md:grid-cols-[minmax(0,1fr)_auto] md:py-16">
        <div>
          <h2 className="text-4xl font-medium text-balance">Not sure which scent is yours?</h2>
          <p className="mt-3 text-lg font-light text-muted-foreground">
            Tell us what you like to wear and we'll help you choose.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="cta">
            <a href={whatsappUrl} target="_blank" rel="noreferrer">
              Ask on WhatsApp
            </a>
          </Button>
          <Button asChild size="cta" variant="outline" className="bg-transparent">
            <Link to="/contact">Contact Us</Link>
          </Button>
        </div>
      </Reveal>
    </section>
  );
}

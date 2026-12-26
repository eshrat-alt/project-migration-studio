import { createFileRoute, Link } from "@tanstack/react-router";

import storyImage from "@/assets/alyara-story.jpg.asset.json";
import heroImage from "@/assets/alyara-trio.jpg.asset.json";
import { HelpBand } from "@/components/help-band";
import { Breadcrumbs } from "@/components/page-header";
import { Reveal } from "@/components/reveal";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Us | Alyara Perfumes" },
      {
        name: "description",
        content: "Alyara Perfumes is a collection of elegant fragrances for men and women, designed to make every moment memorable.",
      },
      { property: "og:title", content: "About Us | Alyara Perfumes" },
      { property: "og:description", content: "Elegant fragrances designed to make every moment memorable." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: About,
});

const STEPS = [
  { title: "Choose your scent", text: "Browse by category, or ask us on WhatsApp if you'd like a suggestion." },
  { title: "Tell us where to deliver", text: "Add your name, phone number and address. You don't need an account." },
  { title: "Pay when it arrives", text: "Every order is Cash on Delivery, so you pay at your door." },
];

function About() {
  return (
    <SiteShell>
      <section className="bg-accent/60">
        <div className="mx-auto max-w-7xl px-5 pt-10 pb-32 md:pt-16 md:pb-52">
          <Breadcrumbs current="About" />
          <h1 className="animate-rise-in mt-6 max-w-4xl text-5xl leading-[1.05] font-medium text-balance md:text-7xl">
            Fragrance that makes every moment memorable
          </h1>
        </div>
      </section>

      <div className="mx-auto -mt-20 max-w-7xl px-5 md:-mt-36">
        <div className="aspect-[4/3] overflow-hidden md:aspect-[2/1]">
          <img
            src={storyImage.url}
            alt="Alyara Oden and Young Rose bottles on a stone ledge with cream silk"
            width={1536}
            height={1024}
            fetchPriority="high"
            className="animate-slow-zoom size-full object-cover object-[80%_40%]"
          />
        </div>
      </div>

      <section className="mx-auto grid max-w-7xl gap-6 px-5 py-16 md:grid-cols-[1fr_1.4fr] md:gap-16 md:py-24">
        <Reveal>
          <h2 className="text-4xl font-medium md:text-5xl">About Alyara Perfumes</h2>
        </Reveal>
        <Reveal delay={100} className="max-w-2xl space-y-5 text-lg leading-relaxed font-light text-muted-foreground">
          <p>
            Alyara Perfumes brings you a collection of elegant fragrances designed to make every moment memorable.
          </p>
          <p>
            Many of our perfumes are our own impressions of fragrances people already love, from bold, masculine scents to
            fresh florals, at prices that suit everyday wear.
          </p>
        </Reveal>
      </section>

      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 md:grid-cols-2 md:gap-16 md:py-24">
          <Reveal className="aspect-square overflow-hidden">
            <img
              src={heroImage.url}
              alt="Alyara A-Y, Golden Dominion and Good Man perfume bottles"
              width={1920}
              height={1920}
              loading="lazy"
              className="size-full object-cover"
            />
          </Reveal>
          <Reveal delay={100}>
            <h2 className="text-4xl font-medium md:text-5xl">How ordering works</h2>
            <ol className="mt-8 divide-y divide-primary-foreground/20 border-y border-primary-foreground/20">
              {STEPS.map((step, i) => (
                <li key={step.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 py-6">
                  <span className="font-display text-3xl leading-none text-gold">{i + 1}</span>
                  <div>
                    <h3 className="text-2xl leading-tight font-medium">{step.title}</h3>
                    <p className="mt-1.5 text-primary-foreground/80">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <Button asChild size="cta" variant="secondary" className="mt-8">
              <Link to="/shop">Shop the Collection</Link>
            </Button>
          </Reveal>
        </div>
      </section>

      <HelpBand />
    </SiteShell>
  );
}

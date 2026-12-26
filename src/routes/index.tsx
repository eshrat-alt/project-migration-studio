import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps, Link, useRouter } from "@tanstack/react-router";
import { ArrowRight, Banknote, MessageCircle, Sparkles } from "lucide-react";
import type { CSSProperties } from "react";

import storyImage from "@/assets/alyara-story.jpg.asset.json";
import heroImage from "@/assets/alyara-trio.jpg.asset.json";
import { CategoryCards } from "@/components/category-cards";
import { HelpBand } from "@/components/help-band";
import { ProductGrid } from "@/components/product-card";
import { Reveal } from "@/components/reveal";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { listProducts } from "@/lib/product-list";
import { activeProductsQuery } from "@/lib/products";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(activeProductsQuery),
  head: () => ({
    meta: [
      { title: "Alyara Perfumes | Luxury Fragrances for Men & Women" },
      {
        name: "description",
        content:
          "Discover your signature scent at Alyara Perfumes. Luxury fragrances for men and women, delivered with Cash on Delivery.",
      },
      { property: "og:title", content: "Alyara Perfumes | Luxury Fragrances for Men & Women" },
      {
        property: "og:description",
        content: "Discover your signature scent. Luxury fragrances delivered with Cash on Delivery.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
  errorComponent: HomeError,
  notFoundComponent: () => (
    <SiteShell>
      <p className="py-24 text-center text-muted-foreground">Page not found.</p>
    </SiteShell>
  ),
});

const PERKS = [
  { icon: Banknote, title: "Cash on Delivery", text: "Pay when your order arrives." },
  { icon: Sparkles, title: "For Men, Women & Unisex", text: "A scent for every style." },
  { icon: MessageCircle, title: "Help on WhatsApp", text: "Ask us anything before you order." },
];

const stagger = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;

function HomeError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <SiteShell>
      <div className="py-24 text-center">
        <h1 className="text-3xl">The shop didn't load</h1>
        <p className="mt-2 text-muted-foreground">Please try again in a moment.</p>
        <Button
          className="mt-6"
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Try again
        </Button>
      </div>
    </SiteShell>
  );
}

function Index() {
  const { data: products } = useSuspenseQuery(activeProductsQuery);
  const newest = listProducts(products, { sort: "newest" }).slice(0, 4);

  return (
    <SiteShell>
      <section className="grid items-center bg-accent md:grid-cols-[minmax(0,1fr)_minmax(0,min(52vw,46rem))]">
        <div className="px-5 py-14 md:py-10 md:pr-10 md:pl-[max(1.25rem,calc((100vw_-_80rem)/2_+_1.25rem))]">
          <h1
            className="animate-rise-in text-6xl leading-[0.98] font-medium text-balance lg:text-7xl xl:text-8xl"
          >
            Elegance in Every Drop.
          </h1>
          <p
            className="animate-rise-in mt-6 max-w-md text-lg font-light text-muted-foreground"
            style={stagger(140)}
          >
            Discover your signature scent in our collection of luxury fragrances.
          </p>
          <div className="animate-rise-in mt-9 flex flex-wrap gap-3" style={stagger(280)}>
            <Button asChild size="cta">
              <Link to="/shop">Shop Now</Link>
            </Button>
            <Button asChild size="cta" variant="outline" className="border-primary bg-transparent">
              <Link to="/about">Our Story</Link>
            </Button>
          </div>
        </div>
        <div className="aspect-square overflow-hidden">
          <img
            src={heroImage.url}
            alt="Three Alyara perfume bottles on stone with draped silk"
            width={1920}
            height={1920}
            fetchPriority="high"
            className="animate-slow-zoom size-full object-cover"
          />
        </div>
      </section>

      <section aria-label="Why shop with us" className="border-b bg-card">
        <ul className="mx-auto grid max-w-7xl gap-x-8 gap-y-5 px-5 py-7 sm:grid-cols-3">
          {PERKS.map((perk) => (
            <li key={perk.title} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
              <perk.icon className="size-6 shrink-0 text-gold-deep" strokeWidth={1.25} />
              <div className="min-w-0">
                <p className="font-display text-xl font-medium">{perk.title}</p>
                <p className="text-sm text-muted-foreground">{perk.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {newest.length > 0 ? (
        <section className="mx-auto max-w-7xl px-5 py-16 md:py-24">
          <Reveal className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-4xl font-medium md:text-5xl">New in the collection</h2>
            <ArrowLink to="/shop">View all perfumes</ArrowLink>
          </Reveal>
          <ProductGrid products={newest} />
        </section>
      ) : null}

      <section className="bg-secondary">
        <div className="mx-auto max-w-7xl px-5 py-16 md:py-24">
          <Reveal className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-4xl font-medium md:text-5xl">Shop by category</h2>
            <ArrowLink to="/categories">Explore categories</ArrowLink>
          </Reveal>
          <CategoryCards />
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 md:grid-cols-[1.35fr_1fr] md:gap-16 md:py-24">
        <Reveal className="aspect-[3/2] overflow-hidden">
          <img
            src={storyImage.url}
            alt="Alyara Oden and Young Rose bottles on a stone ledge with cream silk"
            width={1536}
            height={1024}
            loading="lazy"
            className="size-full object-cover"
          />
        </Reveal>
        <Reveal delay={120}>
          <h2 className="text-4xl font-medium text-balance md:text-5xl">Made for the moments you remember</h2>
          <p className="mt-5 text-lg leading-relaxed font-light text-muted-foreground">
            Alyara Perfumes brings you a collection of elegant fragrances designed to make every moment memorable.
          </p>
          <Button asChild size="cta" variant="outline" className="mt-8 border-primary bg-transparent">
            <Link to="/about">Read Our Story</Link>
          </Button>
        </Reveal>
      </section>

      <HelpBand />
    </SiteShell>
  );
}

function ArrowLink({ to, children }: { to: "/shop" | "/categories"; children: string }) {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-2 pb-1 text-sm tracking-wide text-gold-deep transition-colors hover:text-foreground"
    >
      {children}
      <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
    </Link>
  );
}

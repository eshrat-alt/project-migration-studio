import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps, Link, useRouter } from "@tanstack/react-router";

import { CATEGORY_IMAGES } from "@/components/category-cards";
import { HelpBand } from "@/components/help-band";
import { PageHeader } from "@/components/page-header";
import { Reveal } from "@/components/reveal";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { listProducts } from "@/lib/product-list";
import { activeProductsQuery } from "@/lib/products";
import { CATEGORIES, formatRs } from "@/lib/site";

export const Route = createFileRoute("/categories")({
  loader: ({ context }) => context.queryClient.ensureQueryData(activeProductsQuery),
  head: () => ({
    meta: [
      { title: "Perfume Categories | Alyara Perfumes" },
      { name: "description", content: "Shop Alyara Perfumes by category: men, women and unisex fragrances." },
      { property: "og:title", content: "Perfume Categories | Alyara Perfumes" },
      { property: "og:description", content: "Shop Alyara Perfumes by category: men, women and unisex fragrances." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Categories,
  errorComponent: CategoriesError,
  notFoundComponent: () => (
    <SiteShell>
      <p className="py-24 text-center text-muted-foreground">Page not found.</p>
    </SiteShell>
  ),
});

function CategoriesError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <SiteShell>
      <div className="py-24 text-center">
        <h1 className="text-3xl">The categories didn't load</h1>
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

function Categories() {
  const { data: products } = useSuspenseQuery(activeProductsQuery);
  return (
    <SiteShell>
      <PageHeader crumb="Categories" title="Shop by Category" intro="Three collections, each with its own character." />

      <div className="mx-auto max-w-7xl space-y-8 px-5 py-10 md:space-y-12 md:py-16">
        {CATEGORIES.map((c, i) => {
          const items = listProducts(products, { category: c.value });
          return (
            <Reveal key={c.value}>
              <article className="group grid bg-card md:grid-cols-2">
                <Link
                  to="/shop"
                  search={{ category: c.value }}
                  aria-label={`Shop ${c.label}`}
                  className={`block aspect-[4/5] overflow-hidden md:aspect-auto md:h-full md:max-h-[42rem] ${i % 2 === 1 ? "md:order-last" : ""}`}
                >
                  <img
                    src={CATEGORY_IMAGES[c.value]}
                    alt={`Alyara perfumes for ${c.label.toLowerCase()}`}
                    width={1152}
                    height={1440}
                    {...(i === 0 ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
                    className="size-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
                  />
                </Link>
                <div className="flex flex-col justify-center p-6 sm:p-10 lg:p-16">
                  <h2 className="text-5xl font-medium lg:text-6xl">{c.label}</h2>
                  <p className="mt-3 text-lg font-light text-muted-foreground">{c.text}</p>
                  {items.length > 0 ? (
                    <ul className="mt-8 divide-y border-y">
                      {items.slice(0, 4).map((p) => (
                        <li key={p.id}>
                          <Link
                            to="/product/$id"
                            params={{ id: p.id }}
                            className="flex items-baseline justify-between gap-4 py-3 transition-colors hover:text-gold-deep"
                          >
                            <span className="min-w-0 truncate font-display text-xl">{p.name}</span>
                            <span className="shrink-0 text-sm tabular-nums">{formatRs(p.price)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-8 border-y py-4 text-muted-foreground">New perfumes are coming to this collection.</p>
                  )}
                  <Button asChild size="cta" className="mt-8 self-start">
                    <Link to="/shop" search={{ category: c.value }}>
                      {items.length > 1 ? `Shop all ${items.length} perfumes` : `Shop ${c.label}`}
                    </Link>
                  </Button>
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>

      <HelpBand />
    </SiteShell>
  );
}

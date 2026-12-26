import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, type ErrorComponentProps, Link, notFound, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Breadcrumbs } from "@/components/page-header";
import { ProductGrid } from "@/components/product-card";
import { Reveal } from "@/components/reveal";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
import { activeProductsQuery } from "@/lib/products";
import { CATEGORIES, formatRs, whatsappUrl } from "@/lib/site";

export const Route = createFileRoute("/product/$id")({
  loader: async ({ context, params }) => {
    const products = await context.queryClient.ensureQueryData(activeProductsQuery);
    const product = products.find((p) => p.id === params.id);
    if (!product) throw notFound();
    return { name: product.name, description: product.description, imageUrl: product.image_url };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return { meta: [{ title: "Perfume | Alyara Perfumes" }, { name: "robots", content: "noindex" }] };
    }
    const title = `${loaderData.name} | Alyara Perfumes`;
    const description =
      loaderData.description || `${loaderData.name} by Alyara Perfumes. Delivered with Cash on Delivery.`;
    const image = loaderData.imageUrl?.startsWith("https://") ? loaderData.imageUrl : null;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
    };
  },
  component: ProductPage,
  errorComponent: ProductError,
  notFoundComponent: ProductNotFound,
});

function BackLink() {
  return (
    <Link
      to="/shop"
      className="inline-flex items-center gap-2 text-sm tracking-wide text-muted-foreground transition-colors hover:text-gold-deep"
    >
      <ArrowLeft className="size-4" />
      Back to Collection
    </Link>
  );
}

function ProductNotFound() {
  return (
    <SiteShell>
      <div className="mx-auto max-w-2xl px-5 py-24 text-center">
        <h1 className="text-4xl font-medium">Perfume not found</h1>
        <p className="mt-3 text-muted-foreground">This perfume is no longer available in our collection.</p>
        <div className="mt-8">
          <BackLink />
        </div>
      </div>
    </SiteShell>
  );
}

function ProductError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <SiteShell>
      <div className="py-24 text-center">
        <h1 className="text-3xl">This perfume didn't load</h1>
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

function ProductPage() {
  const { id } = Route.useParams();
  const { data: products } = useSuspenseQuery(activeProductsQuery);
  const product = products.find((p) => p.id === id);
  if (!product) return <ProductNotFound />;
  const related = products.filter((p) => p.id !== product.id && p.category === product.category).slice(0, 4);
  const category = CATEGORIES.find((c) => c.value === product.category);

  return (
    <SiteShell>
      <div className="mx-auto max-w-7xl px-5 py-8 md:py-12">
        <Breadcrumbs current={product.name}>
          <Link to="/shop">Shop</Link>
          <span aria-hidden="true">/</span>
          {category ? (
            <>
              <Link to="/shop" search={{ category: category.value }}>
                {category.label}
              </Link>
              <span aria-hidden="true">/</span>
            </>
          ) : null}
        </Breadcrumbs>
        <div className="mt-8 grid items-start gap-10 md:grid-cols-2 md:gap-14 lg:gap-20">
          {/* keys replay the entrance when the shopper moves to another perfume */}
          <div key={`photo-${product.id}`} className="mx-auto aspect-[2/3] w-full max-w-lg overflow-hidden bg-secondary">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                fetchPriority="high"
                className="animate-slow-zoom size-full object-cover mix-blend-multiply"
              />
            ) : null}
          </div>
          <div key={`info-${product.id}`} className="animate-rise-in md:sticky md:top-32 md:py-6">
            <p className="eyebrow">{product.category}</p>
            <h1 className="mt-3 text-5xl leading-[1.05] font-medium text-balance md:text-6xl">{product.name}</h1>
            <p className="mt-5 font-display text-3xl">{formatRs(product.price)}</p>
            {product.description ? (
              <p className="mt-6 text-lg leading-relaxed font-light whitespace-pre-line text-muted-foreground">
                {product.description}
              </p>
            ) : null}
            {/* key resets the quantity when the shopper moves to another perfume */}
            <BuyBox key={product.id} product={product} />
            <ul className="mt-8 space-y-2 border-t pt-6 text-sm text-muted-foreground">
              <li>Cash on Delivery — pay when your order arrives.</li>
              <li>
                Questions about this fragrance?{" "}
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-gold-deep underline underline-offset-4"
                >
                  Ask us on WhatsApp
                </a>
              </li>
            </ul>
          </div>
        </div>

        {related.length > 0 ? (
          <section className="mt-20 border-t pt-16 md:mt-28">
            <Reveal>
              <h2 className="mb-10 text-4xl font-medium md:text-5xl">You may also like</h2>
            </Reveal>
            <ProductGrid products={related} />
          </section>
        ) : null}
      </div>
    </SiteShell>
  );
}

function BuyBox({ product }: { product: { id: string; name: string; price: number; image_url: string | null } }) {
  const cart = useCart();
  const [quantity, setQuantity] = useState(1);
  return (
    <div className="mt-8 flex flex-wrap items-center gap-4">
      <div className="flex h-12 items-center border">
        <Button
          variant="ghost"
          size="icon"
          className="h-12 w-11"
          aria-label="Decrease quantity"
          disabled={quantity <= 1}
          onClick={() => setQuantity((q) => Math.max(1, q - 1))}
        >
          <Minus />
        </Button>
        <span className="w-10 text-center tabular-nums" data-testid="product-quantity">
          {quantity}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-12 w-11"
          aria-label="Increase quantity"
          disabled={quantity >= 99}
          onClick={() => setQuantity((q) => Math.min(99, q + 1))}
        >
          <Plus />
        </Button>
      </div>
      <Button
        size="cta"
        className="min-w-48 flex-1 px-10 sm:flex-none"
        onClick={() => {
          cart.add(
            { productId: product.id, name: product.name, price: product.price, imageUrl: product.image_url },
            quantity,
          );
          toast.success(`${quantity} × ${product.name} added to your cart`);
        }}
      >
        Add to Cart
      </Button>
    </div>
  );
}

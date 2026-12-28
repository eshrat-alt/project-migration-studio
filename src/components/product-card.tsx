import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

import { Reveal } from "@/components/reveal";
import { Stars, useSocialProof } from "@/components/social";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart";
import type { ShopProduct } from "@/lib/products";
import { formatRs } from "@/lib/site";
import { stockStatus } from "@/lib/stock";

export function ProductCard({ product }: { product: ShopProduct }) {
  const cart = useCart();
  const proof = useSocialProof()(product.id);
  const stock = stockStatus(product.stock);
  return (
    <article className="group flex h-full flex-col">
      <Link
        to="/product/$id"
        params={{ id: product.id }}
        aria-label={`View ${product.name}`}
        className="relative block aspect-[2/3] overflow-hidden bg-secondary transition-shadow duration-500 group-hover:shadow-soft"
      >
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            decoding="async"
            width={600}
            height={900}
            className="size-full object-cover mix-blend-multiply transition-transform duration-[900ms] ease-out group-hover:scale-105"
          />
        ) : null}
        {stock.tone !== "in" ? (
          <span
            className={`absolute top-3 right-3 px-2.5 py-1 text-[0.65rem] tracking-wider uppercase ${
              stock.tone === "out"
                ? "bg-destructive text-destructive-foreground"
                : "bg-gold-deep text-primary-foreground"
            }`}
          >
            {stock.text}
          </span>
        ) : null}
      </Link>
      <p className="eyebrow mt-4 text-[0.65rem]">{product.category}</p>
      <h3 className="mt-1 text-xl leading-tight font-medium sm:text-2xl">
        <Link to="/product/$id" params={{ id: product.id }} className="transition-colors hover:text-gold-deep">
          {product.name}
        </Link>
      </h3>
      {proof.reviewCount > 0 || proof.unitsSold > 0 ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {proof.reviewCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Stars rating={proof.avgRating} className="[&_svg]:size-3" />
              <span className="tabular-nums">({proof.reviewCount})</span>
            </span>
          ) : null}
          {proof.unitsSold > 0 ? <span className="tabular-nums">· {proof.unitsSold} bought</span> : null}
        </div>
      ) : null}
      {product.description ? (
        <p className="mt-1.5 line-clamp-2 hidden text-sm leading-relaxed text-muted-foreground sm:[display:-webkit-box]">
          {product.description}
        </p>
      ) : null}
      <div className="mt-auto pt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="text-base sm:text-lg">{formatRs(product.price)}</p>
          <Link
            to="/product/$id"
            params={{ id: product.id }}
            aria-label={`Details of ${product.name}`}
            className="link-underline text-sm text-muted-foreground transition-colors hover:text-gold-deep"
          >
            Details
          </Link>
        </div>
        <Button
          variant="outline"
          disabled={stock.tone === "out"}
          className="mt-4 h-11 w-full border-primary bg-transparent px-2 text-xs tracking-[0.15em] uppercase transition-[color,background-color,transform] hover:bg-primary hover:text-primary-foreground active:scale-[0.98]"
          onClick={() => {
            cart.add({
              productId: product.id,
              name: product.name,
              price: product.price,
              imageUrl: product.image_url,
            });
            toast.success(`${product.name} added to your cart`);
          }}
        >
          Add to Cart
        </Button>
      </div>
    </article>
  );
}

/** Products side by side: two across on phones, up to four on wide screens. */
export function ProductGrid({ products, replayKey = "" }: { products: readonly ShopProduct[]; replayKey?: string }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
      {products.map((p, i) => (
        // a new replayKey makes the cards glide in again
        <Reveal key={`${replayKey}-${p.id}`} delay={(i % 4) * 80}>
          <ProductCard product={p} />
        </Reveal>
      ))}
    </div>
  );
}

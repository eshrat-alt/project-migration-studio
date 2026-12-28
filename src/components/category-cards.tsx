import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import menImage from "@/assets/category-men.jpg";
import unisexImage from "@/assets/category-unisex.jpg";
import womenImage from "@/assets/category-women.jpg";
import { Reveal } from "@/components/reveal";
import { ResponsiveImage } from "@/components/responsive-image";
import { CATEGORIES, type Category } from "@/lib/site";

export const CATEGORY_IMAGES: Record<Category, string> = {
  men: menImage,
  women: womenImage,
  unisex: unisexImage,
};

export const CATEGORY_WEBP_BASE: Record<Category, string> = {
  men: "/images/category-men",
  women: "/images/category-women",
  unisex: "/images/category-unisex",
};

export function CategoryCards() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {CATEGORIES.map((c, i) => (
        <Reveal key={c.value} delay={i * 100}>
          <Link
            to="/shop"
            search={{ category: c.value }}
            className="group relative block aspect-[4/5] overflow-hidden bg-primary text-primary-foreground"
          >
            <ResponsiveImage
              base={CATEGORY_WEBP_BASE[c.value]}
              fallback={CATEGORY_IMAGES[c.value]}
              alt=""
              width={1152}
              height={1440}
              sizes="(max-width: 768px) 100vw, 33vw"
              className="size-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-105"
            />
            <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-primary/95 via-primary/70 to-transparent px-6 pt-24 pb-6">
              <h3 className="text-4xl font-medium">{c.label}</h3>
              <p className="mt-1 text-sm">{c.text}</p>
              <span className="mt-4 inline-flex items-center gap-2 text-xs tracking-[0.2em] uppercase">
                Shop {c.label}
                <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1.5" />
              </span>
            </div>
          </Link>
        </Reveal>
      ))}
    </div>
  );
}

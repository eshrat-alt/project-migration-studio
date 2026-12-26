import { Link } from "@tanstack/react-router";
import { Menu, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

import logo from "@/assets/alyara-logo.png.asset.json";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useCart } from "@/lib/cart";
import { CATEGORIES, formatRs, SHOP_NAME, WHATSAPP_DISPLAY, whatsappUrl } from "@/lib/site";

const PAGES = [
  { to: "/", label: "Home" },
  { to: "/shop", label: "Shop" },
  { to: "/categories", label: "Categories" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
] as const;

const navLink =
  "link-underline text-sm tracking-wide text-foreground/80 transition-colors hover:text-gold-deep data-[status=active]:text-foreground data-[status=active]:after:scale-x-100";
const footerTitle = "font-sans text-xs tracking-[0.28em] uppercase text-primary-foreground/60";
const footerLink = "text-primary-foreground/85 transition-colors hover:text-gold";

function CartSheet() {
  const cart = useCart();
  return (
    <Sheet open={cart.isOpen} onOpenChange={cart.setOpen}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-6 py-5 text-left">
          <SheetTitle className="font-display text-2xl font-medium">Your Shopping Cart</SheetTitle>
          <SheetDescription>Review your selected fragrances.</SheetDescription>
        </SheetHeader>

        {cart.items.length === 0 ? (
          <div className="flex-1 px-6 py-10 text-center">
            <p className="text-muted-foreground">Your cart is currently empty.</p>
            <Button asChild variant="outline" className="mt-5 h-11 bg-transparent px-6">
              <Link to="/shop" onClick={() => cart.setOpen(false)}>
                Browse perfumes
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="flex-1 divide-y overflow-y-auto px-6">
            {cart.items.map((item) => (
              <li key={item.productId} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-4 py-4">
                <div className="h-20 w-16 overflow-hidden bg-muted">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate text-lg font-medium">{item.name}</h3>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => cart.remove(item.productId)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <p className="text-sm text-muted-foreground">{formatRs(item.price)}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center border">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Decrease quantity of ${item.name}`}
                        onClick={() => cart.changeQuantity(item.productId, -1)}
                      >
                        <Minus />
                      </Button>
                      <span className="w-8 text-center text-sm tabular-nums">{item.quantity}</span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Increase quantity of ${item.name}`}
                        onClick={() => cart.changeQuantity(item.productId, 1)}
                      >
                        <Plus />
                      </Button>
                    </div>
                    <span className="text-sm font-medium tabular-nums">
                      {formatRs(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t bg-card px-6 py-5">
          <div className="flex items-baseline justify-between">
            <span className="eyebrow">Total</span>
            <span className="font-display text-2xl" data-testid="cart-total">
              {formatRs(cart.total)}
            </span>
          </div>
          {cart.items.length > 0 ? (
            <Button asChild size="cta" className="mt-4 w-full">
              <Link to="/checkout" onClick={() => cart.setOpen(false)}>
                Proceed to Checkout
              </Link>
            </Button>
          ) : (
            <Button size="cta" className="mt-4 w-full" disabled>
              Proceed to Checkout
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PageLinks({ className }: { className: string }) {
  return (
    <>
      {PAGES.map((page) => (
        <Link key={page.to} to={page.to} activeOptions={{ exact: page.to === "/", includeSearch: false }} className={className}>
          {page.label}
        </Link>
      ))}
    </>
  );
}

function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label="Open menu" className="-ml-2 lg:hidden [&_svg]:size-5">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex flex-col p-0">
        <SheetHeader className="border-b px-6 py-5 text-left">
          <SheetTitle className="font-display text-2xl font-medium">Menu</SheetTitle>
          <SheetDescription className="sr-only">Pages of the shop</SheetDescription>
        </SheetHeader>
        <nav aria-label="Mobile" className="flex flex-col px-6 py-2" onClick={() => setOpen(false)}>
          <PageLinks className="border-b py-4 font-display text-2xl transition-colors hover:text-gold-deep data-[status=active]:text-gold-deep" />
        </nav>
        <a href={whatsappUrl} target="_blank" rel="noreferrer" className="mt-auto border-t px-6 py-5 text-sm text-muted-foreground">
          WhatsApp: {WHATSAPP_DISPLAY}
        </a>
      </SheetContent>
    </Sheet>
  );
}

function SiteFooter() {
  return (
    <footer className="bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-7xl gap-x-8 gap-y-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1.2fr] lg:py-16">
        <div>
          <p className="font-display text-3xl font-medium">{SHOP_NAME}</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-primary-foreground/75">
            Elegant fragrances designed to make every moment memorable.
          </p>
        </div>
        <nav aria-label="Shop">
          <h2 className={footerTitle}>Shop</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <Link to="/shop" className={footerLink}>
                All Perfumes
              </Link>
            </li>
            {CATEGORIES.map((c) => (
              <li key={c.value}>
                <Link to="/shop" search={{ category: c.value }} className={footerLink}>
                  {c.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Company">
          <h2 className={footerTitle}>Company</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <Link to="/about" className={footerLink}>
                About Us
              </Link>
            </li>
            <li>
              <Link to="/categories" className={footerLink}>
                Categories
              </Link>
            </li>
            <li>
              <Link to="/contact" className={footerLink}>
                Contact
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <h2 className={footerTitle}>Get in touch</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <a href={whatsappUrl} target="_blank" rel="noreferrer" className={footerLink}>
                WhatsApp: {WHATSAPP_DISPLAY}
              </a>
            </li>
            <li className="text-primary-foreground/75">Payment: Cash on Delivery</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-primary-foreground/15">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-sm text-primary-foreground/75">
          <p>© 2026 {SHOP_NAME}. All Rights Reserved.</p>
          <Link to="/admin" className={footerLink}>
            Admin
          </Link>
        </div>
      </div>
    </footer>
  );
}

export function SiteShell({ children }: { children: ReactNode }) {
  const cart = useCart();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="site-header sticky top-0 z-40 border-b bg-card/95 backdrop-blur-md">
        <div className="mx-auto grid h-20 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 lg:h-24">
          <div>
            <MobileMenu />
            <nav aria-label="Main" className="hidden gap-7 lg:flex">
              <PageLinks className={navLink} />
            </nav>
          </div>
          <Link to="/" aria-label={`${SHOP_NAME} home`}>
            <img src={logo.url} alt={SHOP_NAME} width={640} height={618} className="h-16 w-auto transition-transform duration-500 hover:scale-105 lg:h-20" />
          </Link>
          <Button
            variant="ghost"
            aria-label={`Cart, ${cart.count} ${cart.count === 1 ? "item" : "items"}`}
            className="-mr-2 h-11 gap-2 justify-self-end px-2 [&_svg]:size-5"
            onClick={() => cart.setOpen(true)}
          >
            <span className="hidden text-sm font-normal sm:inline">Cart</span>
            <ShoppingBag strokeWidth={1.5} />
            {/* key replays the little bounce every time the number changes */}
            <span
              key={cart.count}
              data-testid="cart-count"
              className="animate-pop min-w-5 rounded-full bg-primary px-1.5 py-0.5 text-center text-xs text-primary-foreground tabular-nums"
            >
              {cart.count}
            </span>
          </Button>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <SiteFooter />
      <CartSheet />
    </div>
  );
}

import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCart } from "@/lib/cart";
import { orderInputSchema } from "@/lib/order-rules";
import { placeOrder } from "@/lib/orders.functions";
import { formatRs } from "@/lib/site";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout | Alyara Perfumes" },
      { name: "description", content: "Complete your Alyara Perfumes order with Cash on Delivery." },
      { property: "og:title", content: "Checkout | Alyara Perfumes" },
      { property: "og:description", content: "Complete your order with Cash on Delivery." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

interface Placed {
  name: string;
  orderNumber: number;
  total: number;
}

function Checkout() {
  const cart = useCart();
  const submitOrder = useServerFn(placeOrder);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);

  const mutation = useMutation({
    mutationFn: submitOrder,
    onSuccess: (result) => {
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPlaced({
        name: name.trim(),
        orderNumber: result.orderNumber,
        total: result.total,
      });
      cart.clear();
    },
    onError: () => setError("We couldn't place your order. Please try again."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = orderInputSchema.safeParse({
      customerName: name,
      customerPhone: phone,
      customerAddress: address,
      trap,
      items: cart.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check your details.");
      return;
    }
    mutation.mutate({ data: parsed.data });
  };

  if (placed) {
    return (
      <SiteShell>
        <div className="mx-auto max-w-xl px-5 py-20 text-center">
          <CheckCircle2 className="mx-auto size-12 text-success" />
          <h1 className="mt-5 text-4xl font-medium">Thank you, {placed.name}!</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Your order has been placed successfully.
          </p>
          <dl className="mx-auto mt-8 max-w-sm divide-y border bg-card text-left">
            <div className="flex justify-between px-5 py-3">
              <dt className="text-muted-foreground">Order number</dt>
              <dd className="font-medium">#{placed.orderNumber}</dd>
            </div>
            <div className="flex justify-between px-5 py-3">
              <dt className="text-muted-foreground">Total</dt>
              <dd className="font-medium">{formatRs(placed.total)}</dd>
            </div>
            <div className="flex justify-between px-5 py-3">
              <dt className="text-muted-foreground">Payment</dt>
              <dd className="font-medium">Cash on Delivery</dd>
            </div>
          </dl>
          <Button asChild size="lg" className="mt-8 h-12 px-10 tracking-widest uppercase">
            <Link to="/shop">Continue Shopping</Link>
          </Button>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell>
      <div className="mx-auto max-w-5xl px-5 py-14">
        <div className="text-center">
          <h1 className="text-4xl font-medium">Complete Your Order</h1>
          <p className="mt-2 text-muted-foreground">Please enter your delivery details.</p>
        </div>

        {cart.items.length === 0 ? (
          <div className="mt-12 text-center">
            <p className="text-muted-foreground">Your cart is empty! Please add products first.</p>
            <Button asChild className="mt-6 h-11 px-8 tracking-widest uppercase">
              <Link to="/shop">
                Browse the Collection
              </Link>
            </Button>
          </div>
        ) : (
          <div className="mt-10 grid gap-8 md:grid-cols-[minmax(0,1fr)_22rem]">
            <form onSubmit={onSubmit} className="space-y-5 bg-card p-6 sm:p-8" noValidate>
              <div className="space-y-2">
                <Label htmlFor="customer-name">Full Name</Label>
                <Input
                  id="customer-name"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="customer-phone">Phone Number</Label>
                <Input
                  id="customer-phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="Enter your phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-11"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="customer-address">Delivery Address</Label>
                <Textarea
                  id="customer-address"
                  autoComplete="street-address"
                  placeholder="Enter your complete address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="min-h-28"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="payment-method">Payment Method</Label>
                <Input id="payment-method" value="Cash on Delivery" readOnly className="h-11 bg-muted" />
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
                  value={trap}
                  onChange={(e) => setTrap(e.target.value)}
                />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                size="lg"
                className="h-12 w-full tracking-widest uppercase"
                disabled={mutation.isPending}
              >
                {mutation.isPending ? "Placing Order..." : "Place Order"}
              </Button>
            </form>

            <aside className="h-fit bg-muted p-6">
              <h2 className="text-2xl font-medium">Order Summary</h2>
              <ul className="mt-4 divide-y divide-border">
                {cart.items.map((item) => (
                  <li key={item.productId} className="flex justify-between gap-3 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{item.name}</span>
                      <span className="text-muted-foreground">
                        {item.quantity} × {formatRs(item.price)}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">{formatRs(item.price * item.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-baseline justify-between border-t border-foreground/20 pt-4">
                <span className="eyebrow">Total</span>
                <span className="font-display text-2xl">{formatRs(cart.total)}</span>
              </div>
            </aside>
          </div>
        )}
      </div>
    </SiteShell>
  );
}

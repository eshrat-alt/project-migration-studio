import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// False while the page first loads: what the shopper already sees then must not blink.
let pageSettled = false;

// Fades its content up into place the first time it scrolls into view.
export function Reveal({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const settle = window.setTimeout(() => {
      pageSettled = true;
    }, 0);
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return () => window.clearTimeout(settle);
    }
    if (el.getBoundingClientRect().top < window.innerHeight) {
      if (pageSettled) el.dataset["reveal"] = "enter";
      return () => window.clearTimeout(settle);
    }
    el.dataset["reveal"] = "hidden";
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          el.dataset["reveal"] = "shown";
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => {
      window.clearTimeout(settle);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className={cn("reveal", className)} style={{ "--delay": `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}

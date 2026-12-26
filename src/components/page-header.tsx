import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** The "Home / Shop / ..." trail: pass the links after Home, then the page's own name. */
export function Breadcrumbs({ current, children }: { current: string; children?: ReactNode }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground [&_a]:transition-colors [&_a:hover]:text-gold-deep">
      <Link to="/">Home</Link>
      <span aria-hidden="true">/</span>
      {children}
      <span aria-current="page" className="text-foreground">
        {current}
      </span>
    </nav>
  );
}

/** Opening band shared by the Shop, Categories and Contact pages. */
export function PageHeader({ crumb, title, intro }: { crumb: string; title: string; intro: string }) {
  return (
    <section className="border-b bg-accent/60">
      <div className="mx-auto max-w-7xl px-5 py-10 md:py-16">
        <Breadcrumbs current={crumb} />
        <h1 className="animate-rise-in mt-6 text-5xl leading-[1.05] font-medium text-balance md:text-6xl">{title}</h1>
        <p className="animate-rise-in mt-4 max-w-xl text-lg font-light text-muted-foreground">{intro}</p>
      </div>
    </section>
  );
}

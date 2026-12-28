-- Order placement idempotency: a retried submission with the same key returns the
-- original order instead of creating a duplicate.
alter table public.orders add column if not exists idempotency_key text;

create unique index if not exists orders_idempotency_key_idx
  on public.orders (idempotency_key)
  where idempotency_key is not null;

-- Indexes supporting the paginated admin lists and storefront reads.
create index if not exists orders_status_created_at_idx
  on public.orders (status, created_at desc, id);
create index if not exists products_active_created_at_idx
  on public.products (is_active, created_at desc, id);
create index if not exists reviews_product_status_idx
  on public.reviews (product_id, status, created_at desc);
create index if not exists faqs_active_sort_idx
  on public.faqs (is_active, sort_order, created_at);
create index if not exists newsletter_subscribers_created_at_idx
  on public.newsletter_subscribers (created_at desc);
create index if not exists coupons_active_idx
  on public.coupons (is_active)
  where is_active;

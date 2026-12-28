create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  phone text not null default '',
  address text not null default '',
  is_blocked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);;

alter table public.profiles enable row level security;;

grant select on public.profiles to authenticated;
grant update (full_name, phone, address, is_blocked) on public.profiles to authenticated;
grant all on public.profiles to service_role;;

drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));;

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));;

drop policy if exists "Admins view all profiles" on public.profiles;
create policy "Admins view all profiles" on public.profiles for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));;

drop policy if exists "Admins update profiles" on public.profiles;
create policy "Admins update profiles" on public.profiles for update to authenticated using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users for each row execute function public.handle_new_user();;

create or replace function public.guard_profile_update()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    new.is_blocked := old.is_blocked;
    new.email := old.email;
    new.id := old.id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;;

drop trigger if exists profiles_guard_update on public.profiles;
create trigger profiles_guard_update before update on public.profiles for each row execute function public.guard_profile_update();;

create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;;

drop trigger if exists on_auth_user_email_sync on auth.users;
create trigger on_auth_user_email_sync after update of email on auth.users for each row execute function public.sync_profile_email();;

insert into public.profiles (id, email, full_name)
select u.id, coalesce(u.email, ''), coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')
from auth.users u
on conflict (id) do nothing;;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;
revoke execute on function public.sync_profile_email() from public, anon, authenticated;;

alter table public.orders add column if not exists customer_id uuid references auth.users(id) on delete set null;;

create index if not exists orders_customer_id_idx on public.orders (customer_id, created_at desc);;

drop policy if exists "Customers view own orders" on public.orders;
create policy "Customers view own orders" on public.orders for select to authenticated using (customer_id = (select auth.uid()));;

drop policy if exists "Customers view own order items" on public.order_items;
create policy "Customers view own order items" on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_items.order_id and o.customer_id = (select auth.uid())));;

create table if not exists public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null check (status in ('pending','confirmed','processing','shipped','out_for_delivery','delivered','cancelled')),
  note text,
  created_at timestamptz not null default now()
);;

create index if not exists order_status_history_order_idx on public.order_status_history (order_id, created_at);;

alter table public.order_status_history enable row level security;;

grant select on public.order_status_history to authenticated;
grant all on public.order_status_history to service_role;;

drop policy if exists "Admins view order history" on public.order_status_history;
create policy "Admins view order history" on public.order_status_history for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));;

drop policy if exists "Customers view own order history" on public.order_status_history;
create policy "Customers view own order history" on public.order_status_history for select to authenticated using (exists (select 1 from public.orders o where o.id = order_status_history.order_id and o.customer_id = (select auth.uid())));;

create or replace function public.log_order_status()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_history (order_id, status) values (new.id, new.status);
  elsif new.status is distinct from old.status then
    insert into public.order_status_history (order_id, status) values (new.id, new.status);
  end if;
  return new;
end $$;;

drop trigger if exists orders_status_history_ins on public.orders;
create trigger orders_status_history_ins after insert or update of status on public.orders for each row execute function public.log_order_status();;

revoke execute on function public.log_order_status() from public, anon, authenticated;;

alter table public.reviews add column if not exists user_id uuid references auth.users(id) on delete set null;;

create index if not exists reviews_user_id_idx on public.reviews (user_id);;

drop policy if exists "Customers add pending reviews" on public.reviews;
create policy "Customers add pending reviews" on public.reviews for insert to authenticated with check (user_id = (select auth.uid()) and status = 'pending' and is_demo = false);;

drop policy if exists "Customers view own reviews" on public.reviews;
create policy "Customers view own reviews" on public.reviews for select to authenticated using (user_id = (select auth.uid()));;

alter table public.products add column if not exists sale_price integer check (sale_price is null or sale_price >= 0);;

alter table public.products add column if not exists is_featured boolean not null default false;;

create table if not exists public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 5 and 255),
  created_at timestamptz not null default now()
);;

alter table public.newsletter_subscribers enable row level security;;

grant insert on public.newsletter_subscribers to anon, authenticated;
grant select, delete on public.newsletter_subscribers to authenticated;
grant all on public.newsletter_subscribers to service_role;;

drop policy if exists "Anyone can subscribe" on public.newsletter_subscribers;
create policy "Anyone can subscribe" on public.newsletter_subscribers for insert to anon, authenticated with check (true);;

drop policy if exists "Admins view subscribers" on public.newsletter_subscribers;
create policy "Admins view subscribers" on public.newsletter_subscribers for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));;

drop policy if exists "Admins delete subscribers" on public.newsletter_subscribers;
create policy "Admins delete subscribers" on public.newsletter_subscribers for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));;

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 3 and 300),
  answer text not null check (char_length(answer) between 1 and 2000),
  category text not null default 'general' check (category in ('general','orders','delivery','payment','products')),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);;

alter table public.faqs enable row level security;;

grant select on public.faqs to anon, authenticated;
grant all on public.faqs to authenticated;
grant all on public.faqs to service_role;;

drop policy if exists "Visitors read active faqs" on public.faqs;
create policy "Visitors read active faqs" on public.faqs for select to anon, authenticated using (is_active);;

drop policy if exists "Admins manage faqs" on public.faqs;
create policy "Admins manage faqs" on public.faqs for all to authenticated using ((select public.has_role((select auth.uid()), 'admin'))) with check ((select public.has_role((select auth.uid()), 'admin')));;

insert into public.faqs (question, answer, category, sort_order) values
  ('How can I place an order?', 'Browse the shop, add your favourite perfumes to the cart, then go to checkout and enter your name, phone number and delivery address. You do not need an account - guest checkout is always available.', 'orders', 1),
  ('How long does delivery take?', 'Orders are usually delivered within 2-4 working days across Pakistan. You can follow every step in My Orders after signing in, or ask us on WhatsApp.', 'delivery', 2),
  ('Can I cancel my order?', 'Yes - you can cancel any order before it is shipped. Message us on WhatsApp at 0347 2383327 with your order number and we will take care of it.', 'orders', 3),
  ('How can I track my order?', 'Sign in with Google and open My Orders to see live status: Pending, Confirmed, Processing, Shipped, Out for Delivery, Delivered. Guests can also ask us on WhatsApp with their order number.', 'orders', 4),
  ('What payment methods are available?', 'Every order is Cash on Delivery - you pay at your door when your perfumes arrive. No advance payment is needed.', 'payment', 5),
  ('How can I contact customer support?', 'WhatsApp us at 0347 2383327 or send a message from the Contact page. We usually reply within a few hours.', 'general', 6),
  ('What kind of perfumes do you sell?', 'Alyara Perfumes offers our own impressions of fragrances people already love - long-lasting scents for men, women and everyone, at prices that suit everyday wear.', 'products', 7),
  ('How do I use a coupon?', 'Enter your coupon code in the coupon box on the checkout page and press Apply. The discount is shown in your order summary before you place the order.', 'payment', 8);;

alter table public.store_settings add column if not exists instagram_url text check (instagram_url is null or char_length(instagram_url) <= 300);;

alter table public.store_settings add column if not exists facebook_url text check (facebook_url is null or char_length(facebook_url) <= 300);;

alter table public.store_settings add column if not exists tiktok_url text check (tiktok_url is null or char_length(tiktok_url) <= 300);;

create or replace function public.dashboard_summary()
returns table (total_orders bigint, pending_orders bigint, revenue bigint, total_products bigint, active_products bigint, total_customers bigint, low_stock_products bigint)
language sql stable security invoker set search_path = public
as $$
  select
    (select count(*) from public.orders)::bigint,
    (select count(*) from public.orders where status = 'pending')::bigint,
    (select coalesce(sum(total), 0) from public.orders where status <> 'cancelled')::bigint,
    (select count(*) from public.products)::bigint,
    (select count(*) from public.products where is_active)::bigint,
    (select count(*) from public.profiles)::bigint,
    (select count(*) from public.products where stock is not null and stock <= 5)::bigint
$$;;

create or replace function public.sales_report(p_from timestamptz default null, p_to timestamptz default null, p_bucket text default 'day')
returns table (bucket_start timestamptz, orders_count bigint, revenue bigint)
language sql stable security invoker set search_path = public
as $$
  select date_trunc(p_bucket, o.created_at) as bucket_start,
         count(*)::bigint as orders_count,
         coalesce(sum(o.total), 0)::bigint as revenue
  from public.orders o
  where o.status <> 'cancelled'
    and (p_from is null or o.created_at >= p_from)
    and (p_to is null or o.created_at < p_to)
  group by 1
  order by 1
$$;;

create or replace function public.top_selling_products(p_limit integer default 10)
returns table (product_id uuid, product_name text, units_sold bigint, revenue bigint)
language sql stable security invoker set search_path = public
as $$
  select oi.product_id,
         max(oi.product_name) as product_name,
         sum(oi.quantity)::bigint as units_sold,
         sum(oi.quantity * oi.unit_price)::bigint as revenue
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  where o.status <> 'cancelled'
  group by oi.product_id
  order by units_sold desc, revenue desc
  limit greatest(p_limit, 1)
$$;;

create or replace function public.category_performance()
returns table (category text, units_sold bigint, revenue bigint)
language sql stable security invoker set search_path = public
as $$
  select coalesce(p.category, 'unknown') as category,
         sum(oi.quantity)::bigint as units_sold,
         sum(oi.quantity * oi.unit_price)::bigint as revenue
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  left join public.products p on p.id = oi.product_id
  where o.status <> 'cancelled'
  group by 1
  order by revenue desc
$$;;

revoke execute on function public.dashboard_summary() from public, anon;
revoke execute on function public.sales_report(timestamptz, timestamptz, text) from public, anon;
revoke execute on function public.top_selling_products(integer) from public, anon;
revoke execute on function public.category_performance() from public, anon;
grant execute on function public.dashboard_summary() to authenticated, service_role;
grant execute on function public.sales_report(timestamptz, timestamptz, text) to authenticated, service_role;
grant execute on function public.top_selling_products(integer) to authenticated, service_role;
grant execute on function public.category_performance() to authenticated, service_role;;

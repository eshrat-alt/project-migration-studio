create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read their own roles" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create or replace function public.grant_owner_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if lower(new.email) in ('eshratfatimabhutto@gmail.com', '2412117@lrk.szabist.edu.pk')
       and new.email_confirmed_at is not null then
      insert into public.user_roles (user_id, role) values (new.id, 'admin')
      on conflict (user_id, role) do nothing;
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$$;
revoke execute on function public.grant_owner_admin() from public, anon, authenticated;

create trigger grant_owner_admin_on_user
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.grant_owner_admin();

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  category text not null default 'unisex' check (category in ('men', 'women', 'unisex')),
  price integer not null check (price >= 0),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index products_created_at_idx on public.products (created_at desc, id);
grant select on public.products to anon;
grant select, insert, update, delete on public.products to authenticated;
grant all on public.products to service_role;
alter table public.products enable row level security;
create policy "Visitors see active products" on public.products
  for select to anon using (is_active);
create policy "Signed-in see active products, admins see all" on public.products
  for select to authenticated
  using (is_active or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins add products" on public.products
  for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins edit products" on public.products
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete products" on public.products
  for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity (start with 1001) unique,
  customer_name text not null,
  customer_phone text not null,
  customer_address text not null,
  total integer not null check (total >= 0),
  payment_method text not null default 'Cash on Delivery',
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  created_at timestamptz not null default now()
);
create index orders_created_at_idx on public.orders (created_at desc, id);
create index orders_status_idx on public.orders (status);
grant select, update, delete on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "Admins view orders" on public.orders
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins update orders" on public.orders
  for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete orders" on public.orders
  for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0)
);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);
grant select on public.order_items to authenticated;
grant all on public.order_items to service_role;
alter table public.order_items enable row level security;
create policy "Admins view order items" on public.order_items
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

create or replace function public.order_stats()
returns table (total_orders bigint, pending_orders bigint, revenue bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select count(*)::bigint,
         (count(*) filter (where status = 'pending'))::bigint,
         coalesce(sum(total) filter (where status <> 'cancelled'), 0)::bigint
  from public.orders
$$;
revoke execute on function public.order_stats() from public, anon;
grant execute on function public.order_stats() to authenticated, service_role;

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 255),
  phone text check (char_length(phone) <= 20),
  message text not null check (char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index contact_messages_created_at_idx on public.contact_messages (created_at desc, id);
grant select, delete on public.contact_messages to authenticated;
grant all on public.contact_messages to service_role;
alter table public.contact_messages enable row level security;
create policy "Admins view contact messages" on public.contact_messages
  for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete contact messages" on public.contact_messages
  for delete to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

insert into public.products (name, description, category, price, image_url, created_at) values
  ('Oud Noir', 'Smoky oud and dark woods with a warm leather trail.', 'men', 2500, '/__l5e/assets-v1/14ded167-093b-4fbd-a427-123cfdacbcc0/oud-noir.jpg', now() - interval '5 minutes'),
  ('Rose Élan', 'Fresh damask rose over soft musk and a hint of peony.', 'women', 3000, '/__l5e/assets-v1/f96528e8-b180-4ca5-ad02-cf8c673e921e/rose-elan.jpg', now() - interval '4 minutes'),
  ('Amber Veil', 'Golden amber, vanilla and sandalwood for day or night.', 'unisex', 2800, '/__l5e/assets-v1/179783d5-6ac7-482e-8e74-f38bf9dfa046/amber-veil.jpg', now() - interval '3 minutes'),
  ('Midnight Cedar', 'Crisp cedarwood, vetiver and black pepper.', 'men', 3200, '/__l5e/assets-v1/1afbaf0e-0d63-4ca4-b1b9-0ddbf1ec139e/midnight-cedar.jpg', now() - interval '2 minutes'),
  ('Jasmine Reverie', 'White jasmine and orange blossom with a creamy finish.', 'women', 2900, '/__l5e/assets-v1/ae73034a-5468-4502-81e3-0eb5b6c92648/jasmine-reverie.jpg', now() - interval '1 minute'),
  ('Musk Sérénité', 'Clean white musk, iris and soft cashmere woods.', 'unisex', 3500, '/__l5e/assets-v1/6711c0e5-9a3f-4784-852a-77432c9e6c7b/musk-serenite.jpg', now());
-- Products: stock
ALTER TABLE public.products ADD COLUMN stock integer;
ALTER TABLE public.products ADD CONSTRAINT products_stock_check CHECK (stock IS NULL OR stock >= 0);
COMMENT ON COLUMN public.products.stock IS 'Units left; NULL means stock is not tracked';

-- Orders: payment status, discount, more delivery statuses
ALTER TABLE public.orders ADD COLUMN payment_status text NOT NULL DEFAULT 'unpaid';
ALTER TABLE public.orders ADD CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('unpaid', 'paid', 'refunded'));
ALTER TABLE public.orders ADD COLUMN discount integer NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD CONSTRAINT orders_discount_check CHECK (discount >= 0);
ALTER TABLE public.orders ADD COLUMN coupon_code text;
ALTER TABLE public.orders ADD COLUMN phone_key text GENERATED ALWAYS AS (regexp_replace(customer_phone, '[^0-9]', '', 'g')) STORED;
CREATE INDEX orders_phone_key_idx ON public.orders (phone_key, created_at DESC);

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%status = ANY%' AND pg_get_constraintdef(oid) LIKE '%shipped%'
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'));

-- Coupons
CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code = upper(code) AND code ~ '^[A-Z0-9_-]{3,30}$'),
  discount_type text NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value integer NOT NULL CHECK (discount_value > 0),
  min_order_amount integer NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_uses integer CHECK (max_uses IS NULL OR max_uses > 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_percent_max CHECK (discount_type <> 'percent' OR discount_value <= 100)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage coupons" ON public.coupons FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- Reviews
CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  reviewer_name text NOT NULL CHECK (char_length(reviewer_name) BETWEEN 1 AND 80),
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(comment) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reviews_product_id_idx ON public.reviews (product_id, created_at DESC);
CREATE INDEX reviews_status_idx ON public.reviews (status, created_at DESC);
GRANT SELECT ON public.reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Visitors see approved reviews" ON public.reviews FOR SELECT TO anon
  USING (status = 'approved' AND NOT is_demo);
CREATE POLICY "Signed-in see approved reviews, admins see all" ON public.reviews FOR SELECT TO authenticated
  USING ((status = 'approved' AND NOT is_demo) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins add demo reviews" ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (is_demo AND (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins moderate reviews" ON public.reviews FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins delete reviews" ON public.reviews FOR DELETE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- Store settings (single row)
CREATE TABLE public.store_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  shop_name text NOT NULL DEFAULT 'Alyara Perfumes' CHECK (char_length(shop_name) BETWEEN 1 AND 60),
  logo_url text CHECK (logo_url IS NULL OR char_length(logo_url) <= 500),
  whatsapp_number text NOT NULL DEFAULT '923472383327' CHECK (whatsapp_number ~ '^[0-9]{8,15}$'),
  phone_display text NOT NULL DEFAULT '0347 2383327' CHECK (char_length(phone_display) BETWEEN 1 AND 30),
  contact_email text CHECK (contact_email IS NULL OR char_length(contact_email) <= 255),
  address text CHECK (address IS NULL OR char_length(address) <= 300),
  currency_symbol text NOT NULL DEFAULT 'Rs.' CHECK (char_length(currency_symbol) BETWEEN 1 AND 6),
  notify_new_orders boolean NOT NULL DEFAULT true,
  notify_new_messages boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.store_settings DEFAULT VALUES;
GRANT SELECT ON public.store_settings TO anon;
GRANT SELECT, UPDATE ON public.store_settings TO authenticated;
GRANT ALL ON public.store_settings TO service_role;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Visitors read store settings" ON public.store_settings FOR SELECT TO anon USING (true);
CREATE POLICY "Signed-in read store settings" ON public.store_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins change store settings" ON public.store_settings FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- Stock and coupon use for a freshly placed order, in one transaction. Server only.
CREATE FUNCTION public.apply_order_effects(_order_id uuid, _coupon_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  tracked integer;
  updated integer;
BEGIN
  WITH wanted AS (
    SELECT product_id, sum(quantity)::integer AS q
    FROM public.order_items
    WHERE order_id = _order_id AND product_id IS NOT NULL
    GROUP BY product_id
  ),
  upd AS (
    UPDATE public.products p SET stock = p.stock - w.q
    FROM wanted w
    WHERE p.id = w.product_id AND p.stock IS NOT NULL AND p.stock >= w.q
    RETURNING p.id
  )
  SELECT
    (SELECT count(*) FROM wanted w JOIN public.products p ON p.id = w.product_id WHERE p.stock IS NOT NULL),
    (SELECT count(*) FROM upd)
  INTO tracked, updated;
  IF updated < tracked THEN
    RAISE EXCEPTION 'OUT_OF_STOCK';
  END IF;

  IF _coupon_id IS NOT NULL THEN
    UPDATE public.coupons SET used_count = used_count + 1
    WHERE id = _coupon_id AND is_active
      AND (expires_at IS NULL OR expires_at > now())
      AND (max_uses IS NULL OR used_count < max_uses);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'COUPON_UNAVAILABLE';
    END IF;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.apply_order_effects(uuid, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_order_effects(uuid, uuid) TO service_role;

-- Customers, built from orders. Runs as the caller, so only admins get rows.
CREATE FUNCTION public.customer_summaries(_search text DEFAULT '')
RETURNS TABLE (
  phone_key text,
  customer_name text,
  customer_phone text,
  customer_address text,
  order_count bigint,
  total_spent bigint,
  first_order_at timestamptz,
  last_order_at timestamptz
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT o.phone_key,
         (array_agg(o.customer_name ORDER BY o.created_at DESC))[1],
         (array_agg(o.customer_phone ORDER BY o.created_at DESC))[1],
         (array_agg(o.customer_address ORDER BY o.created_at DESC))[1],
         count(*)::bigint,
         coalesce(sum(o.total) FILTER (WHERE o.status <> 'cancelled'), 0)::bigint,
         min(o.created_at),
         max(o.created_at)
  FROM public.orders o
  GROUP BY o.phone_key
  HAVING btrim(_search) = ''
      OR bool_or(o.customer_name ILIKE '%' || btrim(_search) || '%')
      OR (regexp_replace(_search, '[^0-9]', '', 'g') <> ''
          AND o.phone_key LIKE '%' || regexp_replace(_search, '[^0-9]', '', 'g') || '%')
  ORDER BY max(o.created_at) DESC, o.phone_key
  LIMIT 500
$$;
REVOKE EXECUTE ON FUNCTION public.customer_summaries(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.customer_summaries(text) TO authenticated, service_role;
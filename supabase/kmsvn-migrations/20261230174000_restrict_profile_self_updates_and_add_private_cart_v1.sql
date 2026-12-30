-- Restrict user self-service profile updates and add a persistent RLS-isolated cart.

REVOKE UPDATE ON TABLE public.profiles FROM authenticated;
GRANT UPDATE (
  full_name,
  phone,
  avatar_url,
  preferred_lang,
  gender_code,
  governorate_code,
  preferred_theme
) ON TABLE public.profiles TO authenticated;

CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cart_items_product_variant_fk
    FOREIGN KEY (product_id, variant_id)
    REFERENCES public.product_variants(product_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT cart_items_user_product_variant_uniq
    UNIQUE NULLS NOT DISTINCT (user_id, product_id, variant_id)
);

CREATE INDEX IF NOT EXISTS cart_items_user_created_idx
  ON public.cart_items(user_id, created_at DESC);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cart_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cart_items TO authenticated;

DROP POLICY IF EXISTS cart_items_read_own ON public.cart_items;
CREATE POLICY cart_items_read_own
ON public.cart_items FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS cart_items_insert_own_active_products ON public.cart_items;
CREATE POLICY cart_items_insert_own_active_products
ON public.cart_items FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.products p
    JOIN public.stores s ON s.id=p.store_id
    WHERE p.id=cart_items.product_id
      AND p.is_active AND NOT p.is_deleted
      AND s.is_active AND NOT s.is_deleted
  )
  AND (
    variant_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.product_variants v
      WHERE v.id=cart_items.variant_id
        AND v.product_id=cart_items.product_id
        AND v.is_active AND NOT v.is_deleted
    )
  )
);

DROP POLICY IF EXISTS cart_items_update_own_active_products ON public.cart_items;
CREATE POLICY cart_items_update_own_active_products
ON public.cart_items FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.products p
    JOIN public.stores s ON s.id=p.store_id
    WHERE p.id=cart_items.product_id
      AND p.is_active AND NOT p.is_deleted
      AND s.is_active AND NOT s.is_deleted
  )
  AND (
    variant_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.product_variants v
      WHERE v.id=cart_items.variant_id
        AND v.product_id=cart_items.product_id
        AND v.is_active AND NOT v.is_deleted
    )
  )
);

DROP POLICY IF EXISTS cart_items_delete_own ON public.cart_items;
CREATE POLICY cart_items_delete_own
ON public.cart_items FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.touch_cart_item_updated_at()
RETURNS trigger LANGUAGE plpgsql
SET search_path TO 'pg_catalog'
AS $function$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_cart_items_updated_at ON public.cart_items;
CREATE TRIGGER trg_cart_items_updated_at
BEFORE UPDATE ON public.cart_items
FOR EACH ROW EXECUTE FUNCTION public.touch_cart_item_updated_at();

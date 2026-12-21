-- Expand product_type values to cover home furnishings and home essentials.
-- The category_id remains the canonical public catalogue filter; product_type
-- provides a stable typed attribute for reports, search facets and future feeds.

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_product_type_chk;

ALTER TABLE public.products
  ADD CONSTRAINT products_product_type_chk
  CHECK (
    product_type IS NULL
    OR product_type = ANY (
      ARRAY[
        'clothing',
        'shoes',
        'bags',
        'accessories',
        'perfumes',
        'beauty',
        'skincare',
        'haircare',
        'beauty_tools',
        'home_furnishings',
        'home_essentials'
      ]::text[]
    )
  );

COMMENT ON CONSTRAINT products_product_type_chk ON public.products IS
  'Restricts product type values to supported marketplace categories, including home furnishings and home essentials.';

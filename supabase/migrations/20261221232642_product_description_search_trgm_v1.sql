-- Add indexed substring search to product descriptions.
-- pg_trgm is already enabled by the existing product name and brand indexes.
CREATE INDEX IF NOT EXISTS products_description_trgm_idx
  ON public.products USING gin (description_ar gin_trgm_ops);

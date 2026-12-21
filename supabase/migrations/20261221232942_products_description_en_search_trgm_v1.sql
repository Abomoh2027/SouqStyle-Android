-- Add trigram support for English product-description searches.
CREATE INDEX IF NOT EXISTS products_description_en_trgm_idx
  ON public.products USING gin (description_en gin_trgm_ops);

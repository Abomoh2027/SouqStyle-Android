-- 2026-12-15 22:03 UTC: Add indexes supporting stock-alert foreign-key lookups.
-- The existing unique index starts with user_id, so it does not efficiently
-- support product_id-only or variant_id-only joins and referenced-row deletes.

create index if not exists stock_alerts_product_id_idx
  on public.stock_alerts (product_id);

create index if not exists stock_alerts_variant_id_idx
  on public.stock_alerts (variant_id);

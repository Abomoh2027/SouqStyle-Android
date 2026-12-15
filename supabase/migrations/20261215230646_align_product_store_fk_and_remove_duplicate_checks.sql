-- Align product ownership with workspace lifecycle and remove redundant checks.
-- Products require a store_id, therefore deleting the owning workspace must be
-- restricted rather than attempting to SET NULL on a NOT NULL column.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.products
  drop constraint if exists products_store_id_fkey;

alter table public.products
  add constraint products_store_id_fkey
  foreign key (store_id)
  references public.workspaces(id)
  on delete restrict
  not valid;

alter table public.products
  validate constraint products_store_id_fkey;

-- Each dropped check is fully covered by an equivalent validated constraint.
alter table public.products
  drop constraint if exists products_compare_price_chk,
  drop constraint if exists products_price_nonneg_chk,
  drop constraint if exists products_stock_nonneg_chk;

alter table public.product_variants
  drop constraint if exists variants_stock_nonneg_chk;

alter table public.cart_items
  drop constraint if exists cart_items_quantity_max;

commit;

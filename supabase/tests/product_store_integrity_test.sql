-- Read-only product/store and order ledger integrity test.
-- Safe to run against production: no DDL or data mutations.
begin;
select jsonb_build_object(
  'product_store_fk_is_restrict_and_validated',
    exists (
      select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid=c.conrelid and a.attname='store_id'
      where c.conrelid='public.products'::regclass
        and c.conname='products_store_id_fkey'
        and c.contype='f'
        and c.convalidated
        and a.attnotnull
        and pg_get_constraintdef(c.oid) like '%ON DELETE RESTRICT%'
    ),
  'orders_store_fk_is_restrict_and_validated',
    exists (
      select 1 from pg_constraint c
      where c.conrelid='public.orders'::regclass
        and c.conname='orders_store_id_fkey'
        and c.contype='f' and c.convalidated
        and pg_get_constraintdef(c.oid) like '%ON DELETE RESTRICT%'
    ),
  'order_items_store_fk_is_restrict_and_validated',
    exists (
      select 1 from pg_constraint c
      where c.conrelid='public.order_items'::regclass
        and c.conname='order_items_store_id_fkey'
        and c.contype='f' and c.convalidated
        and pg_get_constraintdef(c.oid) like '%ON DELETE RESTRICT%'
    ),
  'platform_commissions_workspace_fk_is_restrict_and_validated',
    exists (
      select 1 from pg_constraint c
      where c.conrelid='public.platform_commissions'::regclass
        and c.conname='platform_commissions_workspace_id_fkey'
        and c.contype='f' and c.convalidated
        and pg_get_constraintdef(c.oid) like '%ON DELETE RESTRICT%'
    ),
  'duplicate_product_checks_removed',
    not exists (
      select 1 from pg_constraint
      where conrelid='public.products'::regclass
        and conname in ('products_compare_price_chk','products_price_nonneg_chk','products_stock_nonneg_chk')
    ),
  'duplicate_variant_check_removed',
    not exists (
      select 1 from pg_constraint
      where conrelid='public.product_variants'::regclass
        and conname='variants_stock_nonneg_chk'
    ),
  'duplicate_cart_quantity_check_removed',
    not exists (
      select 1 from pg_constraint
      where conrelid='public.cart_items'::regclass
        and conname='cart_items_quantity_max'
    ),
  'no_products_missing_store',
    not exists (select 1 from public.products where store_id is null),
  'no_products_with_missing_workspace',
    not exists (
      select 1 from public.products p
      left join public.workspaces w on w.id=p.store_id
      where w.id is null
    ),
  'no_order_item_order_store_mismatches',
    not exists (
      select 1 from public.order_items i
      join public.orders o on o.id=i.order_id
      where i.store_id is distinct from o.store_id
    ),
  'no_order_item_product_store_mismatches',
    not exists (
      select 1 from public.order_items i
      join public.products p on p.id=i.product_id
      where i.store_id is distinct from p.store_id
    ),
  'no_order_item_variant_product_mismatches',
    not exists (
      select 1 from public.order_items i
      join public.product_variants v on v.id=i.variant_id
      where i.product_id is distinct from v.product_id
    ),
  'no_platform_fee_order_store_mismatches',
    not exists (
      select 1 from public.platform_fees f
      join public.orders o on o.id=f.order_id
      where f.workspace_id is distinct from o.store_id
    )
) as product_store_integrity_test;
rollback;

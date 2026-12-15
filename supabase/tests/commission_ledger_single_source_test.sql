-- Read-only single-source commission ledger regression test.
-- Safe to run against production: no DDL or data mutations.
begin;
select jsonb_build_object(
  'legacy_order_insert_writer_is_retired',
    not exists (
      select 1 from pg_trigger t
      where t.tgrelid='public.orders'::regclass
        and t.tgname='orders_record_platform_commission'
        and not t.tgisinternal
    ),
  'new_delivery_fee_trigger_is_active',
    exists (
      select 1 from pg_trigger t
      where t.tgrelid='public.orders'::regclass
        and t.tgname='anaqa_platform_fee_trigger'
        and not t.tgisinternal
        and t.tgenabled in ('O','A')
    ),
  'legacy_cancel_cleanup_trigger_is_preserved',
    exists (
      select 1 from pg_trigger t
      where t.tgrelid='public.orders'::regclass
        and t.tgname='orders_void_commission_on_cancel'
        and not t.tgisinternal
        and t.tgenabled in ('O','A')
    ),
  'legacy_trigger_function_is_retained_for_rollback',
    to_regprocedure('private.record_platform_commission_on_order()') is not null,
  'legacy_commission_table_is_rls_protected',
    (select c.relrowsecurity from pg_class c where c.oid='public.platform_commissions'::regclass)
    and exists (
      select 1 from pg_policies p
      where p.schemaname='public'
        and p.tablename='platform_commissions'
        and p.policyname='platform_commissions_deny_client_api'
        and p.cmd='ALL'
        and p.qual='false'
        and p.with_check='false'
    ),
  'platform_fees_has_unique_order_constraint',
    exists (
      select 1 from pg_constraint c
      where c.conrelid='public.platform_fees'::regclass
        and c.conname='platform_fees_order_id_key'
        and c.contype='u'
        and c.convalidated
    ),
  'no_duplicate_platform_fees_per_order',
    not exists (
      select order_id from public.platform_fees
      group by order_id having count(*)>1
    ),
  'all_platform_fees_match_order_store',
    not exists (
      select 1
      from public.platform_fees f
      join public.orders o on o.id=f.order_id
      where f.workspace_id is distinct from o.store_id
    ),
  'legacy_commission_rows_remain_linked_to_existing_orders',
    not exists (
      select 1
      from public.platform_commissions c
      left join public.orders o on o.id=c.order_id
      where c.order_id is not null and o.id is null
    )
) as commission_ledger_single_source_test;
rollback;

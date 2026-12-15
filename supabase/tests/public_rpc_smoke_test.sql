-- Read-only public RPC smoke test for Souq Style.
-- Runs with the anon database role and rolls back its transaction.
-- Safe to run against the live project: no INSERT/UPDATE/DELETE/DDL statements.

begin;
set local role anon;

with first_store as (
  select id
  from public.list_active_stores()
  order by name
  limit 1
)
select jsonb_build_object(
  'anonymous_cannot_select_workspaces',
    not has_table_privilege('anon', 'public.workspaces', 'SELECT'),
  'active_store_rpc_counts_match',
    (select count(*) from public.list_active_stores()) =
    (select count(*) from public.zy_list_active_stores()),
  'store_profile_returns_object',
    coalesce(
      (select jsonb_typeof(public.store_public_profile(id)) = 'object'
       from first_store),
      false
    ),
  'shipping_quote_returns_object',
    coalesce(
      (select jsonb_typeof(public.zy_shipping_quote(id, 'صنعاء', 10000, '')) = 'object'
       from first_store),
      false
    ),
  'category_counts_rpc_callable',
    (select count(*) >= 0 from public.zy_category_counts()),
  'assistant_empty_input_returns_object',
    jsonb_typeof(public.zy_assistant_reply('')) = 'object',
  'assistant_oversized_input_is_handled',
    jsonb_typeof(public.zy_assistant_reply(repeat('x', 501))) = 'object',
  'payment_options_has_expected_public_contract',
    (select array_agg(k order by k) =
      array['accounts','contact','free_shipping_threshold_yer','instructions','methods']::text[]
     from jsonb_object_keys(public.zy_payment_options()) k),
  'product_reviews_rpc_callable',
    (select count(*) >= 0
     from public.zy_product_reviews('00000000-0000-0000-0000-000000000000'::uuid, 5))
) as anon_public_rpc_smoke_test;

rollback;

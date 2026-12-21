begin;

with
bucket_check as (
  select coalesce((select not public from storage.buckets where id='payment-proofs'), false) as private_bucket
),
storage_policy as (
  select qual, with_check from pg_policies
  where schemaname='storage' and tablename='objects'
    and policyname='payment_proofs_read' and cmd='SELECT'
),
upload_policy as (
  select with_check from pg_policies
  where schemaname='storage' and tablename='objects'
    and policyname='payment_proofs_upload' and cmd='INSERT'
),
perm_helper as (select pg_get_functiondef('private.has_workspace_permission(uuid,text)'::regprocedure) as body),
proof_store_fn as (select pg_get_functiondef('public.zy_store_payment_proofs(uuid)'::regprocedure) as body),
store_returns_fn as (select pg_get_functiondef('public.zy_store_returns(uuid)'::regprocedure) as body),
review_proof_fn as (select pg_get_functiondef('public.review_payment_proof(uuid,text,text)'::regprocedure) as body),
review_return_fn as (select pg_get_functiondef('public.review_order_return(uuid,text,text)'::regprocedure) as body),
refund_fn as (select pg_get_functiondef('public.zy_refund_return(uuid,text)'::regprocedure) as body),
request_return_fn as (select pg_get_functiondef('public.request_order_return(uuid,jsonb,text,text)'::regprocedure) as body),
mine_returns_fn as (select pg_get_functiondef('public.zy_my_returns()'::regprocedure) as body),
mine_proofs_fn as (select pg_get_functiondef('public.zy_my_payment_proofs(uuid)'::regprocedure) as body),
admin_returns_fn as (select pg_get_functiondef('public.zy_admin_returns()'::regprocedure) as body)
select
  (select private_bucket from bucket_check) as payment_proofs_bucket_is_private,
  exists(select 1 from storage_policy) as payment_proof_read_policy_exists,
  coalesce((select qual like '%private.has_workspace_permission%' from storage_policy),false) as storage_read_uses_scoped_permission,
  coalesce((select qual not like '%private.is_platform_admin()%' from storage_policy),false) as storage_read_has_no_role_only_admin_bypass,
  position('private.has_platform_permission(''orders.view_all'')' in (select body from perm_helper)) > 0
    and position('private.has_platform_permission(''platform.orders.manage'')' in (select body from perm_helper)) > 0
    as platform_orders_view_requires_explicit_grant,
  (select relrowsecurity from pg_class where oid='public.orders'::regclass) as orders_rls_enabled,
  (select relrowsecurity from pg_class where oid='public.order_items'::regclass) as order_items_rls_enabled,
  (select relrowsecurity from pg_class where oid='public.payment_proofs'::regclass) as payment_proofs_rls_enabled,
  (select relrowsecurity from pg_class where oid='public.order_returns'::regclass) as order_returns_rls_enabled,
  (select relrowsecurity from pg_class where oid='public.order_return_items'::regclass) as return_items_rls_enabled,
  exists(select 1 from pg_policies where schemaname='public' and tablename='orders' and policyname='orders_owner_or_store_read' and qual like '%private.has_workspace_permission%') as order_read_owner_or_scoped_store,
  exists(select 1 from pg_policies where schemaname='public' and tablename='order_items' and policyname='order_items_owner_or_store_read' and qual like '%private.has_workspace_permission%') as item_read_inherits_order_scope,
  exists(select 1 from pg_policies where schemaname='public' and tablename='payment_proofs' and policyname='payment_proofs_read_scoped' and qual like '%private.has_workspace_permission%') as proof_table_read_owner_or_store,
  exists(select 1 from pg_policies where schemaname='public' and tablename='order_returns' and policyname='order_returns_read_customer_or_staff' and qual like '%private.has_workspace_permission%') as return_read_owner_or_store,
  exists(select 1 from pg_policies where schemaname='public' and tablename='order_return_items' and policyname='order_return_items_read_customer_or_staff' and qual like '%private.has_workspace_permission%') as return_items_inherit_return_scope,
  not exists(select 1 from information_schema.role_table_grants where table_schema='public' and grantee='authenticated'
    and table_name in ('orders','order_items','payment_proofs','order_returns','order_return_items','order_payments')
    and privilege_type in ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER')) as no_direct_authenticated_dml,
  coalesce((select qual like '%has_workspace_permission%' and qual like '%orders.view%' from storage_policy),false) as storage_scope_uses_orders_view,
  coalesce((select with_check like '%foldername%' and with_check like '%auth.uid%' from upload_policy),false) as proof_upload_is_owner_folder_only,
  position('where pp.store_id = p_workspace_id' in (select body from proof_store_fn)) > 0 as proof_queue_filters_exact_store,
  position('private.has_workspace_permission(p_workspace_id' in (select body from store_returns_fn)) > 0 as returns_queue_uses_store_scope,
  position('private.has_workspace_permission(v_proof.store_id' in (select body from review_proof_fn)) > 0
    and position('orders.manage' in (select body from review_proof_fn)) > 0 as proof_review_requires_same_store_order_manage,
  position('private.has_workspace_permission(v_return.store_id' in (select body from review_return_fn)) > 0
    and position('orders.manage' in (select body from review_return_fn)) > 0 as return_review_requires_store_order_manage,
  position('private.has_workspace_permission(v_store' in (select body from refund_fn)) > 0
    and position('orders.manage' in (select body from refund_fn)) > 0 as refund_requires_store_order_manage,
  position('o.user_id = v_uid' in (select body from request_return_fn)) > 0
    and position('v_order.status <> ''delivered''' in (select body from request_return_fn)) > 0 as return_request_owner_and_delivered_only,
  position('where r.user_id = (select auth.uid())' in (select body from mine_returns_fn)) > 0 as customer_returns_are_self_only,
  position('pp.user_id = (select auth.uid())' in (select body from mine_proofs_fn)) > 0 as customer_proofs_are_self_only,
  position('private.has_platform_permission(''orders.view_all'')' in (select body from admin_returns_fn)) > 0 as global_returns_need_platform_order_view_grant,
  position('shipping_address ->> ''name''' in (select body from proof_store_fn)) > 0 as proof_queue_reads_checkout_recipient_name,
  not has_function_privilege('anon','public.zy_store_payment_proofs(uuid)','EXECUTE') as anon_cannot_call_store_proof_queue;

rollback;
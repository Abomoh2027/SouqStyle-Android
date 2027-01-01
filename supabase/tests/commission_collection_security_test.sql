SELECT jsonb_build_object(
  'collections_table_exists',to_regclass('public.commission_collections') IS NOT NULL,
  'allocations_table_exists',to_regclass('public.commission_collection_allocations') IS NOT NULL,
  'collections_rls_enabled',(SELECT relrowsecurity FROM pg_class WHERE oid='public.commission_collections'::regclass),
  'allocations_rls_enabled',(SELECT relrowsecurity FROM pg_class WHERE oid='public.commission_collection_allocations'::regclass),
  'authenticated_can_read_collections',has_table_privilege('authenticated','public.commission_collections','SELECT'),
  'anonymous_cannot_read_collections',NOT has_table_privilege('anon','public.commission_collections','SELECT'),
  'authenticated_can_call_collection_rpc',has_function_privilege('authenticated','public.record_commission_collection(uuid,numeric,text,text)','EXECUTE'),
  'anonymous_cannot_call_collection_rpc',NOT has_function_privilege('anon','public.record_commission_collection(uuid,numeric,text,text)','EXECUTE'),
  'collection_rpc_is_security_invoker',
    (SELECT NOT prosecdef FROM pg_proc WHERE oid='public.record_commission_collection(uuid,numeric,text,text)'::regprocedure),
  'implementation_is_security_definer',
    (SELECT prosecdef FROM pg_proc WHERE oid='private.record_commission_collection_impl(uuid,numeric,text,text)'::regprocedure),
  'store_scoped_allocation_fk',
    EXISTS(SELECT 1 FROM pg_constraint WHERE conname='commission_collection_allocations_order_fk'
      AND conrelid='public.commission_collection_allocations'::regclass)
) AS commission_collection_security_test;

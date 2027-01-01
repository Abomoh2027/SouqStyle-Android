-- Read-only trigger wiring regression test.
SELECT jsonb_build_object(
  'delivered_order_accrual_trigger_enabled',
    EXISTS (
      SELECT 1 FROM pg_trigger t
      WHERE t.tgrelid='public.orders'::regclass
        AND t.tgname='trg_auto_settle_delivered_order_commission'
        AND NOT t.tgisinternal
        AND t.tgenabled IN ('O','A')
    ),
  'trigger_calls_guarded_settlement_function',
    position('public.settle_order_commission(NEW.id)' IN pg_get_functiondef('private.record_delivered_order_commission()'::regprocedure)) > 0,
  'trigger_function_is_security_definer',
    (SELECT p.prosecdef FROM pg_proc p WHERE p.oid='private.record_delivered_order_commission()'::regprocedure),
  'trigger_function_not_client_executable',
    NOT has_function_privilege('anon','private.record_delivered_order_commission()','EXECUTE')
    AND NOT has_function_privilege('authenticated','private.record_delivered_order_commission()','EXECUTE')
) AS delivered_commission_trigger_test;

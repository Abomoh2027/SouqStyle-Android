SELECT jsonb_build_object(
  'commission_recalc_trigger_exists',
    EXISTS (
      SELECT 1 FROM pg_trigger t
      WHERE t.tgrelid='public.orders'::regclass
        AND t.tgname='trg_comm_orders' AND NOT t.tgisinternal
    ),
  'delivery_ledger_trigger_exists',
    EXISTS (
      SELECT 1 FROM pg_trigger t
      WHERE t.tgrelid='public.orders'::regclass
        AND t.tgname='trg_z_auto_settle_delivered_order_commission'
        AND NOT t.tgisinternal
    ),
  'commission_recalc_runs_first',
    'trg_comm_orders' < 'trg_z_auto_settle_delivered_order_commission',
  'delivery_ledger_trigger_calls_guarded_function',
    position('private.record_delivered_order_commission()' IN pg_get_triggerdef((
      SELECT t.oid FROM pg_trigger t
      WHERE t.tgrelid='public.orders'::regclass
        AND t.tgname='trg_z_auto_settle_delivered_order_commission'
    ))) > 0
) AS commission_trigger_order_test;

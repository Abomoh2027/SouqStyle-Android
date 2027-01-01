-- Read-only commission policy regression test. It recalculates only inside
-- this transaction and rolls the changes back at the end.
BEGIN;

DO $test$
DECLARE
  v_order uuid;
  v_rate numeric;
  v_commission numeric;
  v_expected_rate numeric;
BEGIN
  SELECT CASE
           WHEN jsonb_typeof(a.value)='number' THEN (a.value #>> '{}')::numeric
           ELSE 1.00
         END
    INTO v_expected_rate
  FROM public.app_settings a
  WHERE a.key='platform_commission_pct';
  v_expected_rate := least(greatest(coalesce(v_expected_rate,1.00),0),100);

  SELECT o.id INTO v_order
  FROM public.orders o
  JOIN public.stores s ON s.id=o.store_id
  WHERE NOT o.is_deleted
    AND o.status <> 'cancelled'::public.order_status
    AND o.created_at >= COALESCE(s.trial_ends_at,s.created_at + interval '1 month')
  ORDER BY o.created_at DESC
  LIMIT 1;

  IF v_order IS NOT NULL THEN
    PERFORM public.recalc_order_commission(v_order);
    SELECT rate_pct,commission
      INTO v_rate,v_commission
    FROM public.order_commissions
    WHERE order_id=v_order;

    IF v_rate IS DISTINCT FROM v_expected_rate THEN
      RAISE EXCEPTION 'Post-trial commission rate mismatch: expected %, got %',
        v_expected_rate,v_rate;
    END IF;
  ELSE
    RAISE NOTICE 'No post-trial order exists; post-trial data assertion skipped.';
  END IF;

  SELECT o.id INTO v_order
  FROM public.orders o
  JOIN public.stores s ON s.id=o.store_id
  WHERE NOT o.is_deleted
    AND o.status <> 'cancelled'::public.order_status
    AND o.created_at < COALESCE(s.trial_ends_at,s.created_at + interval '1 month')
  ORDER BY o.created_at DESC
  LIMIT 1;

  IF v_order IS NOT NULL THEN
    PERFORM public.recalc_order_commission(v_order);
    SELECT rate_pct,commission
      INTO v_rate,v_commission
    FROM public.order_commissions
    WHERE order_id=v_order;

    IF v_rate <> 0 OR v_commission <> 0 THEN
      RAISE EXCEPTION 'Trial order must remain commission-free; got rate %, amount %',
        v_rate,v_commission;
    END IF;
  ELSE
    RAISE NOTICE 'No in-trial order exists; trial data assertion skipped.';
  END IF;
END
$test$;

ROLLBACK;

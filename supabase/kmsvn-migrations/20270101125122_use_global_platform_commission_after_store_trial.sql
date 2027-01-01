-- Align commission calculation with the agreed one-month store trial and global 1% platform fee.
-- The store commission_rate remains zero during trial and is not time-triggered,
-- so it must not be used as the post-trial rate source.
CREATE OR REPLACE FUNCTION public.recalc_order_commission(p_order uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_gross numeric(12,2) := 0;
  v_rate numeric(5,2) := 1.00;
  v_customer uuid;
  v_store uuid;
  v_status public.order_status;
  v_trial_end timestamptz;
  v_trial_order boolean := false;
  v_marketer uuid;
  v_m_pct numeric(5,2) := 0;
  v_marketer_amount numeric(12,2) := 0;
  v_comm numeric(12,2) := 0;
BEGIN
  SELECT o.customer_id,o.store_id,o.status,
         COALESCE(s.trial_ends_at,s.created_at + interval '1 month')
    INTO v_customer,v_store,v_status,v_trial_end
  FROM public.orders o
  JOIN public.stores s ON s.id=o.store_id
  WHERE o.id=p_order;

  IF v_store IS NULL THEN RETURN; END IF;

  IF v_status='cancelled' THEN
    UPDATE public.order_commissions
    SET status='waived',rate_pct=0,commission=0,
        marketer_pct=0,marketer_amount=0,platform_amount=0
    WHERE order_id=p_order;
    RETURN;
  END IF;

  -- Charge product lines after order-level coupons; delivery is excluded.
  -- Offer discounts are already reflected in unit_price.
  SELECT greatest(
           coalesce(sum(oi.unit_price*oi.qty),0)
           - coalesce(max(o.discount_total),0),
           0
         )
    INTO v_gross
  FROM public.orders o
  LEFT JOIN public.order_items oi ON oi.order_id=o.id
  WHERE o.id=p_order
  GROUP BY o.id;

  -- Use the platform-wide fee for every store owner role. The stored
  -- stores.commission_rate can remain zero after a time-based trial expires.
  SELECT CASE
           WHEN jsonb_typeof(a.value)='number'
             THEN (a.value #>> '{}')::numeric
           ELSE 1.00
         END
    INTO v_rate
  FROM public.app_settings a
  WHERE a.key='platform_commission_pct';
  v_rate := least(greatest(coalesce(v_rate,1.00),0),100);

  SELECT p.referred_by INTO v_marketer
  FROM public.profiles p
  WHERE p.id=v_customer;

  IF v_marketer IS NOT NULL THEN
    SELECT greatest(coalesce(bp.marketer_rate,0),0)
      INTO v_m_pct
    FROM public.profiles mp
    JOIN public.user_subscriptions us ON us.user_id=mp.id
    JOIN public.billing_plans bp ON bp.code=us.plan_code
    WHERE mp.id=v_marketer AND mp.role='marketer'
      AND mp.status='active' AND NOT mp.is_deleted
      AND us.status IN ('trial','active') AND us.ends_at>now()
      AND bp.audience='marketer' AND bp.is_active
    ORDER BY us.created_at DESC
    LIMIT 1;
  END IF;

  v_trial_order := COALESCE(
    (SELECT created_at < v_trial_end FROM public.orders WHERE id=p_order),
    false
  );

  IF v_trial_order THEN
    v_rate:=0;
    v_m_pct:=0;
  ELSE
    -- Marketer shares are capped at the platform fee; total charge remains 1%.
    v_m_pct:=least(coalesce(v_m_pct,0),v_rate);
  END IF;

  v_comm:=round(v_gross*v_rate/100.0,2);
  v_marketer_amount:=least(v_comm,round(v_gross*v_m_pct/100.0,2));

  INSERT INTO public.order_commissions(
    order_id,store_id,gross_amount,rate_pct,commission,marketer_id,marketer_pct,
    marketer_amount,platform_amount,status
  )
  VALUES(
    p_order,v_store,v_gross,v_rate,v_comm,v_marketer,v_m_pct,
    v_marketer_amount,greatest(0,v_comm-v_marketer_amount),'pending'
  )
  ON CONFLICT(order_id) DO UPDATE SET
    gross_amount=excluded.gross_amount,
    rate_pct=excluded.rate_pct,
    commission=excluded.commission,
    marketer_id=excluded.marketer_id,
    marketer_pct=excluded.marketer_pct,
    marketer_amount=excluded.marketer_amount,
    platform_amount=excluded.platform_amount,
    status=CASE WHEN public.order_commissions.status='waived'
                THEN 'waived' ELSE public.order_commissions.status END;
END;
$function$;

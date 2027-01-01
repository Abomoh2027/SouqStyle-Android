-- Make the commission dashboard show the effective post-trial rate.
-- stores.commission_rate can remain at zero after the trial because time passing
-- does not fire the store update trigger; use the trial timestamp + global setting.
CREATE OR REPLACE FUNCTION private.get_commission_collection_report_impl(p_store_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(
  store_id uuid,
  store_name text,
  owner_name text,
  store_phone text,
  whatsapp_phone text,
  orders_count bigint,
  gross_sales numeric,
  commission_total numeric,
  pending_commission numeric,
  collected_commission numeric,
  commission_rate numeric,
  trial_ends_at timestamp with time zone,
  collection_message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;

  IF p_store_id IS NULL THEN
    IF NOT private.has_system_permission('commissions.report') THEN
      RAISE EXCEPTION 'عرض التقرير الجماعي متاح للمطور أو للمدير المفوض فقط' USING ERRCODE='42501';
    END IF;
  ELSE
    IF NOT private.is_admin()
       AND NOT private.has_system_permission('commissions.report')
       AND NOT private.has_store_permission(p_store_id,'reports.view')
       AND NOT private.has_store_permission(p_store_id,'subscriptions.view') THEN
      RAISE EXCEPTION 'لا تملك صلاحية عرض تقرير عمولات هذا المتجر' USING ERRCODE='42501';
    END IF;
  END IF;

  RETURN QUERY
  SELECT
    s.id,s.name,p.full_name,s.phone,
    CASE
      WHEN regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g')=''
        THEN NULL
      WHEN left(regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g'),3)='967'
        THEN regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g')
      WHEN left(regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g'),1)='0'
        THEN '967'||substring(regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g') from 2)
      ELSE '967'||regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g')
    END,
    count(DISTINCT o.id),
    coalesce(sum(o.subtotal),0),
    coalesce(sum(CASE WHEN oc.status<>'waived' THEN oc.commission ELSE 0 END),0),
    coalesce(sum(CASE WHEN oc.status='pending' THEN oc.commission ELSE 0 END),0),
    coalesce(sum(CASE WHEN oc.status='collected' THEN oc.commission ELSE 0 END),0),
    CASE
      WHEN COALESCE(s.trial_ends_at,s.created_at + interval '1 month') > now() THEN 0
      ELSE COALESCE((
        SELECT CASE
                 WHEN jsonb_typeof(a.value)='number' THEN (a.value #>> '{}')::numeric
                 ELSE 1.00
               END
        FROM public.app_settings a
        WHERE a.key='platform_commission_pct'
      ),1.00)
    END,
    COALESCE(s.trial_ends_at,s.created_at + interval '1 month'),
    CASE WHEN coalesce(sum(CASE WHEN oc.status='pending' THEN oc.commission ELSE 0 END),0)>=20000
      THEN 'مرحباً '||coalesce(p.full_name,'تاجرنا الكريم')||
           '، نذكّركم بأن إجمالي عمولة منصة زِيّ المستحقة لمتجر '||s.name||
           ' بلغ '||to_char(coalesce(sum(CASE WHEN oc.status='pending' THEN oc.commission ELSE 0 END),0),'FM999,999,990.00')||
           ' ريال يمني. يرجى مراجعة لوحة العمولات وإتمام السداد. شكراً لكم.'
      ELSE NULL END
  FROM public.stores s
  LEFT JOIN public.profiles p ON p.id=s.owner_id
  LEFT JOIN public.orders o ON o.store_id=s.id AND NOT o.is_deleted
  LEFT JOIN public.order_commissions oc ON oc.order_id=o.id
  WHERE NOT s.is_deleted AND (p_store_id IS NULL OR s.id=p_store_id)
  GROUP BY s.id,s.name,p.full_name,s.phone,s.whatsapp,p.phone,s.created_at,s.commission_rate,s.trial_ends_at
  ORDER BY s.name;
END;
$function$;

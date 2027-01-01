-- Reports and reminders show only delivered, fully paid, uncollected balances.
CREATE OR REPLACE FUNCTION private.get_commission_collection_report_impl(p_store_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(store_id uuid,store_name text,owner_name text,store_phone text,whatsapp_phone text,
  orders_count bigint,gross_sales numeric,commission_total numeric,pending_commission numeric,
  collected_commission numeric,commission_rate numeric,trial_ends_at timestamptz,collection_message text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','private'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF p_store_id IS NULL THEN
    IF NOT (private.is_developer() OR private.is_admin() OR private.has_system_permission('commissions.report')) THEN
      RAISE EXCEPTION 'عرض التقرير الجماعي متاح للمطور أو للمدير المفوض فقط' USING ERRCODE='42501';
    END IF;
  ELSIF NOT (private.is_developer() OR private.is_admin() OR private.has_system_permission('commissions.report')
    OR private.has_store_permission(p_store_id,'reports.view')
    OR private.has_store_permission(p_store_id,'subscriptions.view')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية عرض تقرير عمولات هذا المتجر' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
  SELECT s.id,s.name,p.full_name,s.phone,
    CASE WHEN regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g')=''
      THEN NULL
      WHEN left(regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g'),3)='967'
      THEN regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g')
      WHEN left(regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g'),1)='0'
      THEN '967'||substring(regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g') from 2)
      ELSE '967'||regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g') END,
    coalesce(x.orders_count,0),coalesce(x.gross_sales,0),coalesce(x.commission_total,0),
    coalesce(x.pending_commission,0),coalesce(x.collected_commission,0),
    CASE WHEN coalesce(s.trial_ends_at,s.created_at+interval '1 month')>now() THEN 0
      ELSE coalesce((SELECT CASE WHEN jsonb_typeof(a.value)='number' THEN (a.value #>> '{}')::numeric ELSE 1.00 END
        FROM public.app_settings a WHERE a.key='platform_commission_pct'),1.00) END,
    coalesce(s.trial_ends_at,s.created_at+interval '1 month'),
    CASE WHEN coalesce(x.pending_commission,0)>=20000 THEN
      'مرحباً '||coalesce(p.full_name,'تاجرنا الكريم')||
      '، نذكّركم بأن إجمالي عمولة منصة زِيّ القابلة للتحصيل لمتجر '||s.name||
      ' بلغ '||to_char(coalesce(x.pending_commission,0),'FM999,999,990.00')||
      ' ريال يمني. يرجى مراجعة لوحة العمولات وإتمام السداد. شكراً لكم.'
      ELSE NULL END
  FROM public.stores s LEFT JOIN public.profiles p ON p.id=s.owner_id
  LEFT JOIN LATERAL (
    SELECT count(DISTINCT o.id) orders_count,coalesce(sum(o.subtotal),0) gross_sales,
      coalesce(sum(CASE WHEN oc.status<>'waived' THEN oc.commission ELSE 0 END),0) commission_total,
      coalesce(sum(CASE WHEN o.status='delivered' AND l.order_id IS NOT NULL
        THEN greatest(oc.commission-coalesce(a.allocated,0),0) ELSE 0 END),0) pending_commission,
      coalesce(sum(coalesce(a.allocated,0)),0) collected_commission
    FROM public.orders o LEFT JOIN public.order_commissions oc ON oc.order_id=o.id
    LEFT JOIN public.commission_ledger l ON l.order_id=o.id
    LEFT JOIN LATERAL (SELECT sum(ca.amount) allocated FROM public.commission_collection_allocations ca
      WHERE ca.order_id=o.id) a ON true
    WHERE o.store_id=s.id AND NOT o.is_deleted
  ) x ON true
  WHERE NOT s.is_deleted AND (p_store_id IS NULL OR s.id=p_store_id)
  ORDER BY s.name;
END;
$function$;

CREATE OR REPLACE FUNCTION private.get_commission_whatsapp_reminders_impl(p_store_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(store_id uuid,store_name text,owner_name text,whatsapp_phone text,pending_commission numeric,
  currency_code text,collection_message text,whatsapp_url text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','private'
AS $function$
DECLARE r record; v_phone text; v_message text; v_bytes bytea; v_encoded text; v_byte integer; i integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF p_store_id IS NULL THEN
    IF NOT (private.is_developer() OR private.is_admin() OR private.has_system_permission('commissions.report')) THEN
      RAISE EXCEPTION 'عرض المطالبات الجماعية متاح لمطور النظام أو المدير المفوض فقط' USING ERRCODE='42501';
    END IF;
  ELSIF NOT (private.is_developer() OR private.is_admin() OR private.has_system_permission('commissions.report')
    OR private.has_store_permission(p_store_id,'subscriptions.view')
    OR private.has_store_permission(p_store_id,'reports.view')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية عرض مطالبة عمولة هذا المتجر' USING ERRCODE='42501';
  END IF;
  FOR r IN
    SELECT s.id sid,s.name sname,p.full_name owner_name,s.currency_code curr,
      coalesce(sum(greatest(oc.commission-coalesce(a.allocated,0),0)),0)::numeric pending
    FROM public.stores s JOIN public.profiles p ON p.id=s.owner_id
    JOIN public.orders o ON o.store_id=s.id AND NOT o.is_deleted AND o.status='delivered'
    JOIN public.order_commissions oc ON oc.order_id=o.id AND oc.status='pending'
    JOIN public.commission_ledger l ON l.order_id=o.id
    LEFT JOIN LATERAL (SELECT sum(ca.amount) allocated FROM public.commission_collection_allocations ca
      WHERE ca.order_id=o.id) a ON true
    WHERE NOT s.is_deleted AND (p_store_id IS NULL OR s.id=p_store_id) AND o.currency_code=s.currency_code
    GROUP BY s.id,s.name,p.full_name,s.currency_code
    HAVING coalesce(sum(greatest(oc.commission-coalesce(a.allocated,0),0)),0)>=20000
    ORDER BY pending DESC,s.name
  LOOP
    SELECT regexp_replace(coalesce(nullif(s.whatsapp,''),nullif(s.phone,''),nullif(p.phone,''),''),'[^0-9]','','g')
    INTO v_phone FROM public.stores s JOIN public.profiles p ON p.id=s.owner_id WHERE s.id=r.sid;
    IF v_phone IS NULL OR v_phone='' THEN
      whatsapp_phone:=NULL; whatsapp_url:=NULL;
    ELSE
      IF left(v_phone,3)<>'967' THEN
        IF left(v_phone,1)='0' THEN v_phone:='967'||substring(v_phone from 2);
        ELSE v_phone:='967'||v_phone; END IF;
      END IF;
    END IF;
    v_message:='مرحباً '||coalesce(r.owner_name,'تاجرنا الكريم')||
      '، نذكّركم بأن إجمالي عمولة منصة زِيّ القابلة للتحصيل لمتجر '||r.sname||
      ' بلغ '||to_char(r.pending,'FM999,999,990.00')||
      ' ريال يمني. يرجى مراجعة لوحة العمولات وإتمام السداد. شكراً لكم.';
    v_encoded:=''; v_bytes:=convert_to(v_message,'UTF8');
    IF v_phone IS NOT NULL AND v_phone<>'' THEN
      FOR i IN 0..length(v_bytes)-1 LOOP
        v_byte:=get_byte(v_bytes,i);
        IF (v_byte BETWEEN 48 AND 57) OR (v_byte BETWEEN 65 AND 90)
          OR (v_byte BETWEEN 97 AND 122) OR v_byte IN (45,46,95,126)
        THEN v_encoded:=v_encoded||chr(v_byte);
        ELSE v_encoded:=v_encoded||'%'||upper(lpad(to_hex(v_byte),2,'0')); END IF;
      END LOOP;
      whatsapp_url:='https://wa.me/'||v_phone||'?text='||v_encoded;
    END IF;
    store_id:=r.sid; store_name:=r.sname; owner_name:=r.owner_name;
    whatsapp_phone:=v_phone; pending_commission:=r.pending; currency_code:=r.curr;
    collection_message:=v_message; RETURN NEXT;
  END LOOP;
END;
$function$;

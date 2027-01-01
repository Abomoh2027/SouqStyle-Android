-- Auditable merchant commission collection with FIFO allocations and partial receipts.
CREATE TABLE IF NOT EXISTS public.commission_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  currency_code text NOT NULL DEFAULT 'YER',
  reference_no text,
  notes text,
  received_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  received_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commission_collections_store_id_id_key UNIQUE (store_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS commission_collections_store_reference_uidx
ON public.commission_collections(store_id,lower(reference_no))
WHERE reference_no IS NOT NULL AND btrim(reference_no) <> '';
CREATE TABLE IF NOT EXISTS public.commission_collection_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL,
  collection_id uuid NOT NULL,
  order_id uuid NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commission_collection_allocations_collection_order_key UNIQUE(collection_id,order_id),
  CONSTRAINT commission_collection_allocations_collection_fk
    FOREIGN KEY(store_id,collection_id)
    REFERENCES public.commission_collections(store_id,id) ON DELETE RESTRICT,
  CONSTRAINT commission_collection_allocations_order_fk
    FOREIGN KEY(store_id,order_id)
    REFERENCES public.orders(store_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS commission_collection_allocations_order_idx
ON public.commission_collection_allocations(order_id);
CREATE INDEX IF NOT EXISTS commission_collections_store_date_idx
ON public.commission_collections(store_id,received_at DESC);
ALTER TABLE public.commission_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commission_collection_allocations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS commission_collections_read ON public.commission_collections;
CREATE POLICY commission_collections_read ON public.commission_collections
FOR SELECT TO authenticated
USING (private.is_developer() OR private.is_admin()
  OR private.has_system_permission('commissions.report')
  OR owns_store(store_id) OR private.has_store_permission(store_id,'reports.view'));
DROP POLICY IF EXISTS commission_collection_allocations_read ON public.commission_collection_allocations;
CREATE POLICY commission_collection_allocations_read ON public.commission_collection_allocations
FOR SELECT TO authenticated
USING (private.is_developer() OR private.is_admin()
  OR private.has_system_permission('commissions.report')
  OR owns_store(store_id) OR private.has_store_permission(store_id,'reports.view'));
REVOKE ALL ON public.commission_collections FROM PUBLIC, anon;
REVOKE ALL ON public.commission_collection_allocations FROM PUBLIC, anon;
GRANT SELECT ON public.commission_collections,public.commission_collection_allocations TO authenticated;
CREATE OR REPLACE FUNCTION private.record_commission_collection_impl(
  p_store_id uuid,p_amount numeric,p_reference_no text DEFAULT NULL,p_notes text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_currency text;
  v_outstanding numeric(14,2) := 0;
  v_remaining numeric(14,2);
  v_collection_id uuid;
  v_row record;
  v_alloc numeric(14,2);
  v_allocations jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول' USING ERRCODE='42501'; END IF;
  IF NOT (private.is_developer() OR private.is_admin()
          OR private.has_system_permission('commissions.report')) THEN
    RAISE EXCEPTION 'لا تملك صلاحية تسجيل تحصيل عمولات المتاجر' USING ERRCODE='42501';
  END IF;
  IF p_store_id IS NULL OR p_amount IS NULL OR p_amount <= 0
     OR p_amount <> round(p_amount,2) THEN
    RAISE EXCEPTION 'المتجر والمبلغ الصحيح مطلوبان' USING ERRCODE='22023';
  END IF;
  SELECT s.currency_code INTO v_currency FROM public.stores s
  WHERE s.id=p_store_id AND NOT s.is_deleted FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'المتجر غير موجود'; END IF;
  SELECT coalesce(sum(oc.commission-coalesce(a.allocated,0)),0)
    INTO v_outstanding
  FROM public.order_commissions oc
  JOIN public.orders o ON o.id=oc.order_id AND o.store_id=p_store_id
  JOIN public.commission_ledger l ON l.order_id=o.id
  LEFT JOIN LATERAL (
    SELECT sum(x.amount) AS allocated FROM public.commission_collection_allocations x
    WHERE x.order_id=o.id
  ) a ON true
  WHERE oc.store_id=p_store_id AND oc.status='pending'
    AND o.status='delivered' AND NOT o.is_deleted
    AND o.currency_code=v_currency AND oc.commission>coalesce(a.allocated,0);
  IF p_amount > v_outstanding THEN
    RAISE EXCEPTION 'مبلغ التحصيل يتجاوز العمولات المستحقة القابلة للتحصيل. المتاح: % %',
      v_outstanding,v_currency USING ERRCODE='22023';
  END IF;
  INSERT INTO public.commission_collections(store_id,amount,currency_code,reference_no,notes,received_by)
  VALUES(p_store_id,p_amount,v_currency,nullif(btrim(p_reference_no),''),
         nullif(btrim(p_notes),''),v_uid)
  RETURNING id INTO v_collection_id;
  v_remaining:=p_amount;
  FOR v_row IN
    SELECT oc.order_id,oc.commission,coalesce(a.allocated,0) AS allocated
    FROM public.order_commissions oc
    JOIN public.orders o ON o.id=oc.order_id AND o.store_id=p_store_id
    JOIN public.commission_ledger l ON l.order_id=o.id
    LEFT JOIN LATERAL (
      SELECT sum(x.amount) AS allocated FROM public.commission_collection_allocations x
      WHERE x.order_id=o.id
    ) a ON true
    WHERE oc.store_id=p_store_id AND oc.status='pending'
      AND o.status='delivered' AND NOT o.is_deleted
      AND o.currency_code=v_currency AND oc.commission>coalesce(a.allocated,0)
    ORDER BY o.delivered_at NULLS LAST,o.created_at,oc.order_id
    FOR UPDATE OF oc
  LOOP
    EXIT WHEN v_remaining<=0;
    v_alloc:=least(v_remaining,v_row.commission-v_row.allocated);
    IF v_alloc>0 THEN
      INSERT INTO public.commission_collection_allocations(store_id,collection_id,order_id,amount)
      VALUES(p_store_id,v_collection_id,v_row.order_id,v_alloc);
      v_remaining:=v_remaining-v_alloc;
      IF v_row.allocated+v_alloc>=v_row.commission THEN
        UPDATE public.order_commissions SET status='collected'
        WHERE order_id=v_row.order_id AND status='pending';
      END IF;
      v_allocations:=v_allocations||jsonb_build_array(
        jsonb_build_object('order_id',v_row.order_id,'amount',v_alloc));
    END IF;
  END LOOP;
  IF v_remaining<>0 THEN
    RAISE EXCEPTION 'تعذر توزيع كامل مبلغ التحصيل؛ أُلغيت العملية' USING ERRCODE='40001';
  END IF;
  RETURN jsonb_build_object('collection_id',v_collection_id,'store_id',p_store_id,
    'amount',p_amount,'currency_code',v_currency,'allocations',v_allocations,'received_at',now());
END;
$function$;
REVOKE ALL ON FUNCTION private.record_commission_collection_impl(uuid,numeric,text,text) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.record_commission_collection(
  p_store_id uuid,p_amount numeric,p_reference_no text DEFAULT NULL,p_notes text DEFAULT NULL
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path TO ''
AS $function$ SELECT private.record_commission_collection_impl($1,$2,$3,$4); $function$;
REVOKE ALL ON FUNCTION public.record_commission_collection(uuid,numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_commission_collection(uuid,numeric,text,text) TO authenticated;

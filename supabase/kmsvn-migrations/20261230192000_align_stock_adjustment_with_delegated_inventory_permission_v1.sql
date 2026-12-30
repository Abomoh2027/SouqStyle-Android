CREATE OR REPLACE FUNCTION private.adjust_stock(
  p_product uuid,
  p_variant uuid,
  p_delta integer,
  p_type text DEFAULT 'adjustment',
  p_note text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','extensions'
AS $function$
DECLARE
  v_store uuid;
  v_current integer;
  v_new integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول';
  END IF;

  IF p_product IS NULL OR p_delta IS NULL OR p_delta=0 THEN
    RAISE EXCEPTION 'المنتج والكمية مطلوبان ولا يمكن أن تكون الكمية صفراً';
  END IF;

  IF p_type NOT IN ('initial','adjustment','damage') THEN
    RAISE EXCEPTION 'نوع حركة المخزون غير صحيح';
  END IF;

  IF p_note IS NOT NULL AND length(p_note)>500 THEN
    RAISE EXCEPTION 'ملاحظة حركة المخزون يجب ألا تتجاوز 500 حرف';
  END IF;

  SELECT pr.store_id,pr.stock
    INTO v_store,v_current
  FROM public.products pr
  WHERE pr.id=p_product AND NOT pr.is_deleted
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'المنتج غير موجود أو محذوف';
  END IF;

  IF NOT (
    private.has_store_permission(v_store,'inventory.manage')
    OR private.is_admin()
  ) THEN
    RAISE EXCEPTION 'غير مصرّح لك بتعديل المخزون' USING ERRCODE='42501';
  END IF;

  IF p_variant IS NOT NULL THEN
    SELECT v.stock INTO v_current
    FROM public.product_variants v
    WHERE v.id=p_variant AND v.product_id=p_product
      AND v.is_active AND NOT v.is_deleted
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'متغير المنتج غير موجود أو غير نشط';
    END IF;

    v_new:=v_current+p_delta;
    IF v_new<0 THEN
      RAISE EXCEPTION 'المخزون غير كافٍ؛ الرصيد الحالي % والكمية المطلوبة %',v_current,abs(p_delta);
    END IF;

    UPDATE public.product_variants SET stock=v_new
    WHERE id=p_variant AND product_id=p_product;
  ELSE
    IF EXISTS (
      SELECT 1 FROM public.product_variants v
      WHERE v.product_id=p_product AND v.is_active AND NOT v.is_deleted
    ) THEN
      RAISE EXCEPTION 'للمنتج مقاسات أو ألوان؛ حدّد المتغير المطلوب';
    END IF;

    v_new:=v_current+p_delta;
    IF v_new<0 THEN
      RAISE EXCEPTION 'المخزون غير كافٍ؛ الرصيد الحالي % والكمية المطلوبة %',v_current,abs(p_delta);
    END IF;

    UPDATE public.products SET stock=v_new WHERE id=p_product;
  END IF;

  INSERT INTO public.inventory_movements
    (store_id,product_id,variant_id,movement_type_code,qty_change,balance_after,note,created_by)
  VALUES
    (v_store,p_product,p_variant,p_type,p_delta,v_new,nullif(trim(p_note),''),auth.uid());

  RETURN v_new;
END;
$function$;

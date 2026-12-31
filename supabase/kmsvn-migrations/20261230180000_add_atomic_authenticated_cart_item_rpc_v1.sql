-- Atomic authenticated add-to-cart operation.
-- The caller cannot supply a user id; ownership is derived from auth.uid().

CREATE OR REPLACE FUNCTION public.add_cart_item(
  p_product uuid,
  p_variant uuid DEFAULT NULL,
  p_quantity integer DEFAULT 1
)
RETURNS public.cart_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_existing public.cart_items%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_store public.stores%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول' USING ERRCODE='28000';
  END IF;

  IF p_product IS NULL OR p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 100 THEN
    RAISE EXCEPTION 'بيانات المنتج أو الكمية غير صحيحة' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id=p_product AND is_active AND NOT is_deleted
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'المنتج غير متاح حالياً' USING ERRCODE='P0002';
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id=v_product.store_id AND is_active AND NOT is_deleted
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'المتجر غير نشط' USING ERRCODE='P0002';
  END IF;

  IF v_product.merchant_id=v_user OR v_store.owner_id=v_user
     OR EXISTS (
       SELECT 1 FROM public.store_members m
       WHERE m.store_id=v_product.store_id
         AND m.user_id=v_user
         AND m.is_active AND NOT m.is_deleted
     ) THEN
    RAISE EXCEPTION 'لا يمكنك إضافة منتجات متجرك إلى سلة الشراء' USING ERRCODE='42501';
  END IF;

  IF p_variant IS NOT NULL THEN
    SELECT * INTO v_variant
    FROM public.product_variants
    WHERE id=p_variant
      AND product_id=p_product
      AND is_active
      AND NOT is_deleted
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'تركيبة المقاس أو اللون غير متاحة' USING ERRCODE='P0002';
    END IF;
  ELSIF EXISTS (
    SELECT 1 FROM public.product_variants v
    WHERE v.product_id=p_product AND v.is_active AND NOT v.is_deleted
  ) THEN
    RAISE EXCEPTION 'اختر المقاس واللون قبل الإضافة' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_existing
  FROM public.cart_items
  WHERE user_id=v_user
    AND product_id=p_product
    AND variant_id IS NOT DISTINCT FROM p_variant
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.cart_items
    SET quantity=least(quantity+p_quantity,100)
    WHERE id=v_existing.id
    RETURNING * INTO v_existing;
    RETURN v_existing;
  END IF;

  INSERT INTO public.cart_items(user_id,product_id,variant_id,quantity)
  VALUES(v_user,p_product,p_variant,p_quantity)
  RETURNING * INTO v_existing;

  RETURN v_existing;
END;
$function$;

REVOKE ALL ON FUNCTION public.add_cart_item(uuid,uuid,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_cart_item(uuid,uuid,integer) TO authenticated;

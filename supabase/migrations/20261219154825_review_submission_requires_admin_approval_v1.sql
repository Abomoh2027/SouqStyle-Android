-- Route all reviews submitted through the legacy Supabase RPC to moderation.
-- Keep the delivered-order eligibility checks and authenticated-only execute grant.
CREATE OR REPLACE FUNCTION public.zy_submit_review(
  p_product_id uuid,
  p_rating integer,
  p_text text DEFAULT ''::text,
  p_images jsonb DEFAULT '[]'::jsonb
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
DECLARE
  v_order uuid;
  v_uid uuid := (select auth.uid());
  v_images jsonb := coalesce(p_images, '[]'::jsonb);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'سجّل الدخول لتقييم المنتج.' USING errcode = '42501';
  END IF;
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'التقييم يجب أن يكون من ١ إلى ٥ نجوم.';
  END IF;
  IF p_text IS NOT NULL AND length(p_text) > 2000 THEN
    RAISE EXCEPTION 'نص التقييم طويل جدًا (الحد ٢٠٠٠ حرف).';
  END IF;
  IF jsonb_typeof(v_images) <> 'array' THEN
    RAISE EXCEPTION 'صور التقييم غير صالحة.';
  END IF;
  IF jsonb_array_length(v_images) > 3 THEN
    RAISE EXCEPTION 'يمكن إرفاق ٣ صور كحد أقصى للتقييم.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(v_images) e
    WHERE e NOT LIKE '%/storage/v1/object/public/review-media/%'
  ) THEN
    RAISE EXCEPTION 'روابط صور التقييم غير صالحة.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id) THEN
    RAISE EXCEPTION 'المنتج غير موجود.';
  END IF;

  SELECT o.id
    INTO v_order
    FROM public.orders o
    JOIN public.order_items oi ON oi.order_id = o.id
   WHERE o.user_id = v_uid
     AND oi.product_id = p_product_id
     AND o.status = 'delivered'
   ORDER BY o.created_at DESC
   LIMIT 1;

  IF v_order IS NULL THEN
    RAISE EXCEPTION 'التقييم متاح بعد استلام الطلب فقط.';
  END IF;

  INSERT INTO public.reviews(
    user_id, product_id, order_id, rating, review_text, is_published, images
  )
  VALUES (
    v_uid, p_product_id, v_order, p_rating,
    coalesce(btrim(p_text), ''), false, v_images
  )
  ON CONFLICT (user_id, product_id, order_id)
  DO UPDATE
     SET rating = excluded.rating,
         review_text = excluded.review_text,
         images = excluded.images,
         is_published = false,
         created_at = now();

  RETURN 'تم استلام تقييمك، وسيظهر بعد مراجعته واعتماده.';
END;
$function$;

ALTER TABLE public.product_variants ADD COLUMN IF NOT EXISTS color_hex text;
ALTER TABLE public.product_variants DROP CONSTRAINT IF EXISTS product_variants_color_hex_check;
ALTER TABLE public.product_variants ADD CONSTRAINT product_variants_color_hex_check
CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$');

CREATE OR REPLACE FUNCTION public.save_store_product_v2(p_product jsonb, p_variants jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_uid uuid:=auth.uid();
  v_store uuid;
  v_owner uuid;
  v_product_id uuid;
  v_category uuid;
  v_name text;
  v_name_en text;
  v_description text;
  v_description_en text;
  v_image text;
  v_price numeric(12,2);
  v_compare numeric(12,2);
  v_stock integer;
  v_sku text;
  v_barcode text;
  v_gender text;
  v_age_group text;
  v_material text;
  v_tags text[];
  v_low_stock integer;
  v_variant jsonb;
  v_size text;
  v_color text;
  v_color_hex text;
  v_variant_id uuid;
  v_variant_stock integer;
  v_price_override numeric(12,2);
  v_variant_sku text;
  v_variant_barcode text;
  v_seen uuid[]:=ARRAY[]::uuid[];
  v_product public.products%ROWTYPE;
  v_variants jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول'; END IF;
  IF p_product IS NULL OR jsonb_typeof(p_product)<>'object' THEN
    RAISE EXCEPTION 'بيانات المنتج غير صحيحة';
  END IF;
  IF p_variants IS NULL OR jsonb_typeof(p_variants)<>'array' THEN
    RAISE EXCEPTION 'قائمة المقاسات والألوان غير صحيحة';
  END IF;

  v_store:=nullif(p_product->>'store_id','')::uuid;
  IF v_store IS NULL THEN RAISE EXCEPTION 'اختر المتجر أولاً'; END IF;
  v_owner := private.lock_active_store_for_product(v_store);

  v_name:=nullif(btrim(coalesce(p_product->>'name','')),'');
  v_name_en:=nullif(btrim(coalesce(p_product->>'name_en','')),'');
  v_description:=nullif(btrim(coalesce(p_product->>'description','')),'');
  v_description_en:=nullif(btrim(coalesce(p_product->>'description_en','')),'');
  v_image:=nullif(btrim(coalesce(p_product->>'image_url',p_product->>'photo','')),'');
  v_price:=nullif(p_product->>'price','')::numeric;
  v_compare:=nullif(coalesce(p_product->>'compare_at_price',p_product->>'compare_at'),'')::numeric;
  v_stock:=greatest(coalesce(nullif(p_product->>'stock','')::integer,0),0);
  v_sku:=nullif(btrim(coalesce(p_product->>'sku','')),'');
  v_barcode:=nullif(btrim(coalesce(p_product->>'barcode','')),'');
  v_gender:=coalesce(nullif(p_product->>'gender_code',''),'unisex');
  v_age_group:=nullif(btrim(coalesce(p_product->>'age_group_code','')),'');
  v_material:=nullif(btrim(coalesce(p_product->>'material','')),'');
  v_low_stock:=greatest(coalesce(nullif(p_product->>'low_stock_threshold','')::integer,3),0);

  SELECT coalesce(array_agg(trim(value)),ARRAY[]::text[])
  INTO v_tags
  FROM jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(p_product->'tags')='array'
      THEN p_product->'tags' ELSE '[]'::jsonb END
  ) AS t(value)
  WHERE length(trim(value))>0;

  IF v_name IS NULL THEN RAISE EXCEPTION 'اسم المنتج مطلوب'; END IF;
  IF v_price IS NULL OR v_price<=0 THEN RAISE EXCEPTION 'السعر الحالي يجب أن يكون أكبر من صفر'; END IF;
  IF v_image IS NULL THEN RAISE EXCEPTION 'أضف صورة المنتج قبل الحفظ'; END IF;
  IF v_compare IS NOT NULL AND v_compare<v_price THEN
    RAISE EXCEPTION 'السعر قبل التخفيض يجب ألا يقل عن السعر الحالي';
  END IF;
  IF length(coalesce(v_sku,''))>100 OR length(coalesce(v_barcode,''))>100 THEN
    RAISE EXCEPTION 'رمز SKU أو الباركود أطول من الحد المسموح';
  END IF;
  IF v_gender NOT IN ('male','female','unisex') THEN
    RAISE EXCEPTION 'قيمة النوع غير صحيحة';
  END IF;
  IF jsonb_array_length(p_variants)>300 THEN
    RAISE EXCEPTION 'عدد تركيبات المقاس واللون كبير جداً';
  END IF;

  IF nullif(p_product->>'category_id','') IS NOT NULL
     AND (p_product->>'category_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_category:=(p_product->>'category_id')::uuid;
  ELSIF nullif(p_product->>'category','') IS NOT NULL THEN
    SELECT c.id INTO v_category
    FROM public.categories c
    WHERE c.slug=p_product->>'category' AND NOT coalesce(c.is_deleted,false)
    LIMIT 1;
  END IF;

  IF nullif(p_product->>'id','') IS NOT NULL
     AND (p_product->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_product_id:=(p_product->>'id')::uuid;
    UPDATE public.products
    SET name=v_name,
        name_en=v_name_en,
        description=v_description,
        description_en=v_description_en,
        brand=nullif(btrim(coalesce(p_product->>'brand','')),''),
        category_id=v_category,
        price=v_price,
        compare_at_price=v_compare,
        image_url=v_image,
        stock=CASE WHEN jsonb_array_length(p_variants)>0 THEN 0 ELSE v_stock END,
        sku=v_sku,
        barcode=v_barcode,
        gender_code=v_gender,
        age_group_code=v_age_group,
        material=v_material,
        tags=v_tags,
        low_stock_threshold=v_low_stock,
        is_active=coalesce((p_product->>'is_active')::boolean,true),
        updated_at=now()
    WHERE id=v_product_id AND store_id=v_store AND NOT is_deleted
    RETURNING * INTO v_product;
    IF NOT FOUND THEN RAISE EXCEPTION 'المنتج غير موجود في هذا المتجر'; END IF;
  ELSE
    INSERT INTO public.products(
      store_id,merchant_id,category_id,name,name_en,description,description_en,brand,
      price,compare_at_price,image_url,stock,sku,barcode,gender_code,age_group_code,
      material,tags,low_stock_threshold,is_active
    )
    VALUES(
      v_store,v_owner,v_category,v_name,v_name_en,v_description,v_description_en,
      nullif(btrim(coalesce(p_product->>'brand','')),''),
      v_price,v_compare,v_image,
      CASE WHEN jsonb_array_length(p_variants)>0 THEN 0 ELSE v_stock END,
      v_sku,v_barcode,v_gender,v_age_group,v_material,v_tags,v_low_stock,
      coalesce((p_product->>'is_active')::boolean,true)
    )
    RETURNING * INTO v_product;
    v_product_id:=v_product.id;
  END IF;

  FOR v_variant IN SELECT value FROM jsonb_array_elements(p_variants)
  LOOP
    v_size:=coalesce(nullif(btrim(coalesce(v_variant->>'size_code',v_variant->>'size','')),''),'one_size');
    v_color:=coalesce(nullif(btrim(coalesce(v_variant->>'color_code',v_variant->>'color','')),''),'default_color');
    v_color_hex:=nullif(upper(btrim(coalesce(v_variant->>'color_hex',''))),'');
    IF v_color_hex IS NOT NULL AND v_color_hex !~ '^#[0-9A-F]{6}$' THEN
      RAISE EXCEPTION 'invalid color hex';
    END IF;
    v_variant_stock:=greatest(coalesce(nullif(v_variant->>'stock','')::integer,0),0);
    v_price_override:=nullif(v_variant->>'price_override','')::numeric;
    v_variant_sku:=nullif(btrim(coalesce(v_variant->>'sku','')),'');
    v_variant_barcode:=nullif(btrim(coalesce(v_variant->>'barcode','')),'');
    v_variant_id:=NULL;

    IF nullif(v_variant->>'id','') IS NOT NULL
       AND (v_variant->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      SELECT id INTO v_variant_id
      FROM public.product_variants
      WHERE id=(v_variant->>'id')::uuid AND product_id=v_product_id
      FOR UPDATE;
    END IF;

    IF v_variant_id IS NULL THEN
      SELECT id INTO v_variant_id
      FROM public.product_variants
      WHERE product_id=v_product_id
        AND coalesce(size_code,'')=v_size
        AND coalesce(color_code,'')=v_color
        AND NOT is_deleted
      ORDER BY is_active DESC,created_at
      LIMIT 1
      FOR UPDATE;
    END IF;

    IF v_variant_id IS NULL THEN
      INSERT INTO public.product_variants(
        product_id,size_code,color_code,color_hex,stock,price_override,sku,barcode,is_active,is_deleted
      )
      VALUES(
        v_product_id,v_size,v_color,v_color_hex,v_variant_stock,v_price_override,
        v_variant_sku,v_variant_barcode,true,false
      )
      RETURNING id INTO v_variant_id;
    ELSE
      UPDATE public.product_variants
      SET size_code=v_size,color_code=v_color,color_hex=v_color_hex,stock=v_variant_stock,
          price_override=v_price_override,sku=v_variant_sku,barcode=v_variant_barcode,
          is_active=true,is_deleted=false,updated_at=now()
      WHERE id=v_variant_id AND product_id=v_product_id;
    END IF;

    v_seen:=array_append(v_seen,v_variant_id);
  END LOOP;

  IF jsonb_array_length(p_variants)>0 THEN
    UPDATE public.product_variants
    SET is_active=false,updated_at=now()
    WHERE product_id=v_product_id AND is_active
      AND NOT (id=ANY(v_seen));
  ELSE
    UPDATE public.product_variants
    SET is_active=false,updated_at=now()
    WHERE product_id=v_product_id AND is_active;
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id=v_product_id;

  SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.size_code,v.color_code),'[]'::jsonb)
  INTO v_variants
  FROM public.product_variants v
  WHERE v.product_id=v_product_id AND NOT v.is_deleted;

  RETURN jsonb_build_object('product',to_jsonb(v_product),'variants',v_variants);
END;
$function$
;

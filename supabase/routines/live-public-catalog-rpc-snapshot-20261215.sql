-- Live function-definition snapshot captured from the production PostgreSQL catalog.
-- Captured 2026-12-15 UTC after migration 20261215215735.
-- This is a current-definition reference snapshot, not the exact original migration body.
-- Do not replay blindly against a populated database; validate dependencies, grants and ownership first.

CREATE OR REPLACE FUNCTION public.zy_assistant_reply(p_message text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_msg text;
  v_raw text := coalesce(p_message, '');
  v_type text;
  v_gender text;
  v_color text;
  v_size text;
  v_max bigint;
  v_min bigint;
  v_sort text;
  v_kw text;
  v_noun text;
  v_noun_label text;
  v_products jsonb;
  v_count integer := 0;
  v_attempt integer := 0;
  v_reply text;
  v_min_price bigint;
  v_chips jsonb := '[]'::jsonb;
  v_note text := '';
begin
  if length(v_raw) > 500 then
    return jsonb_build_object('reply','الرسالة طويلة جداً. اختصر طلبك إلى 500 حرف كحد أقصى.','intent','help','products','[]'::jsonb,'chips',jsonb_build_array('عباية سوداء','حذاء مقاس 41','شنطة نسائية'));
  end if;
  if length(btrim(v_raw)) = 0 then
    return jsonb_build_object(
      'reply', 'اكتب ما تبحث عنه: نوع القطعة، لونها، مقاسك، أو ميزانيتك.',
      'intent', 'help',
      'products', '[]'::jsonb,
      'chips', jsonb_build_array('فستان سهرة تحت 30,000', 'أحذية مقاس 41', 'شنطة سوداء')
    );
  end if;

  -- توحيد الأرقام والحروف
  v_msg := lower(btrim(translate(v_raw, '٠١٢٣٤٥٦٧٨٩', '0123456789')));

  -- تحية؟
  if v_msg ~ '(مرحبا|السلام|اهلا|أهلا|هلا|صباح|مساء)' and length(v_msg) < 25 then
    return jsonb_build_object(
      'reply', 'أهلًا بك في سوق ستايل 🌿 ابحث بالعربية: «عباية سوداء مقاس M تحت 25 ألف» أو اسألني عن مقاسك.',
      'intent', 'greeting',
      'products', '[]'::jsonb,
      'chips', jsonb_build_array('عباية سوداء', 'فستان مناسبات', 'أحذية رجالية')
    );
  end if;

  -- سؤال مقاس؟
  if v_msg ~ '(مقاسي|مقاس مناسب|اي مقاس|أي مقاس|كيف اعرف|كيف أعرف)' then
    return jsonb_build_object(
      'reply', 'لاختيار المقاس: افتح صفحة المنتج واطّلع على «جدول المقاسات» بالسنتيمتر. إن كنت بين مقاسين اختر الأكبر للقصّات الضيقة، واذكر طولك ووزنك هنا وسأرشّح لك مقاسًا.',
      'intent', 'size_help',
      'products', '[]'::jsonb,
      'chips', jsonb_build_array('جدول مقاسات العبايات', 'أحذية مقاس 40', 'ملابس أطفال')
    );
  end if;

  -- النوع
  if v_msg ~ '(حذاء|أحذية|سنيكرز|كعب|صندل|شبشب|جزم)' then
    v_type := 'shoes'; v_kw := 'حذاء';
  elsif v_msg ~ '(حقيبة|حقائب|شنطة|شنط|جزدان|محفظة)' then
    v_type := 'bags'; v_kw := 'حقيبة';
  elsif v_msg ~ '(ساعة|نظارة|حزام|اكسسوار|إكسسوار|طقم اكسسوار)' then
    v_type := 'accessories'; v_kw := 'اكسسوار';
  elsif v_msg ~ '(فستان|عباية|قمیص|قميص|بنطال|بنطلون|تيشيرت|جاكيت|تنورة|بلوزة|جلابية|ملابس|طقم)' then
    v_type := 'clothing';
  end if;

  -- اسم القطعة (للدقة داخل القسم نفسه)
  v_noun := case
    when v_msg ~ '(عباية|عبايات)' then 'عباي'
    when v_msg ~ '(فستان|فساتين)' then 'فستان'
    when v_msg ~ '(تنورة|جيبة)' then 'تنور'
    when v_msg ~ '(بلوزة|قميص نسائي)' then 'بلوز'
    when v_msg ~ '(تيشيرت|تي شيرت)' then 'تيشيرت'
    when v_msg ~ '(قميص)' then 'قميص'
    when v_msg ~ '(بنطال|بنطلون|جينز)' then 'بنطال'
    when v_msg ~ '(جاكيت|معطف)' then 'جاكيت'
    when v_msg ~ '(جلابية|جلابيه)' then 'جلابي'
    when v_msg ~ '(بجامة|بيجامة)' then 'بجام'
    when v_msg ~ '(حذاء|سنيكرز|كعب|صندل)' then 'حذا'
    when v_msg ~ '(حقيبة|شنطة|شنط)' then 'حقيب'
    when v_msg ~ '(ساعة)' then 'ساعة'
    when v_msg ~ '(نظارة)' then 'نظار'
    when v_msg ~ '(حزام)' then 'حزام'
    else null end;

  v_noun_label := case
    when v_noun = 'عباي' then 'عبايات'
    when v_noun = 'فستان' then 'فساتين'
    when v_noun = 'تنور' then 'تنانير'
    when v_noun = 'بلوز' then 'بلوزات'
    when v_noun = 'تيشيرت' then 'تيشيرتات'
    when v_noun = 'قميص' then 'قمصان'
    when v_noun = 'بنطال' then 'بناطيل'
    when v_noun = 'جاكيت' then 'جاكيتات'
    when v_noun = 'جلابي' then 'جلاليب'
    when v_noun = 'بجام' then 'بجامات'
    when v_noun = 'حذا' then 'أحذية'
    when v_noun = 'حقيب' then 'حقائب'
    when v_noun = 'ساعة' then 'ساعات'
    when v_noun = 'نظار' then 'نظارات'
    when v_noun = 'حزام' then 'أحزمة'
    else null end;

  -- الجنس
  if v_msg ~ '(نساء|نسائي|نسائيه|نسائية|بنات|حريمي|فستان|عباية|بلوزة|تنورة)' then
    v_gender := 'women';
  elsif v_msg ~ '(رجال|رجالي|رجالية|شبابي|شباب)' then
    v_gender := 'men';
  elsif v_msg ~ '(أطفال|اطفال|طفل|طفلة|ولادي|بناتي صغار)' then
    v_gender := 'kids';
  end if;

  -- اللون
  v_color := case
    when v_msg ~ '(أسود|اسود|سوداء|black)' then 'أسود'
    when v_msg ~ '(أبيض|ابيض|بيضاء|white)' then 'أبيض'
    when v_msg ~ '(أحمر|احمر|حمراء|red)' then 'أحمر'
    when v_msg ~ '(أزرق|ازرق|زرقاء|blue)' then 'أزرق'
    when v_msg ~ '(أخضر|اخضر|خضراء|green)' then 'أخضر'
    when v_msg ~ '(وردي|زهري|بينك|pink)' then 'وردي'
    when v_msg ~ '(بيج|كريمي|نود|beige)' then 'بيج'
    when v_msg ~ '(بني|بنية|brown)' then 'بني'
    when v_msg ~ '(رمادي|فضي|gray)' then 'رمادي'
    when v_msg ~ '(كحلي|نيلي|navy)' then 'كحلي'
    when v_msg ~ '(ذهبي|ذهبية|gold)' then 'ذهبي'
    else null end;

  -- المقاس
  v_size := (select m[1] from regexp_matches(upper(v_msg), '\m(XXL|XL|XS|S|M|L)\M') as m limit 1);
  if v_size is null then
    v_size := (select m[1] from regexp_matches(v_msg, '\m(3[6-9]|4[0-5])\M') as m limit 1);
  end if;

  -- الميزانية
  v_max := (select m[1]::bigint from regexp_matches(replace(v_msg, ',', ''), '([0-9]{3,6})') as m limit 1);
  if v_max is not null and v_max < 500 then v_max := null; end if;
  if v_max is not null and v_msg ~ '(أكثر من|اكثر من|فوق)' then
    v_min := v_max; v_max := null;
  end if;

  -- الترتيب
  if v_msg ~ '(أرخص|ارخص|رخيص|اقتصادي)' then
    v_sort := 'price';
  elsif v_msg ~ '(أفضل|افضل|الأكثر|الاكثر|مبيع|مشهور)' then
    v_sort := 'popular';
  end if;

  -- بحث تدريجي: مع كل الفلاتر ثم تخفيفها
  while v_attempt < 3 loop
    select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb), count(*)
      into v_products, v_count
    from (
      select p.id,
             p.name_ar,
             p.price_yer,
             p.compare_at_price_yer,
             p.average_rating,
             coalesce(p.images[1], '') as image_url,
             coalesce(w.name, '') as store_name,
             p.product_type,
             p.gender
      from public.products p
      left join public.workspaces w on w.id = p.store_id
      where p.is_published and w.status = 'active' and w.workspace_type = 'store'
        and (v_attempt >= 2 or v_noun is null or p.name_ar ilike '%' || v_noun || '%')
        and (v_attempt >= 2 or v_type is null or p.product_type = v_type)
        and (v_attempt >= 2 or v_gender is null or p.gender = v_gender)
        and (v_attempt >= 1 or v_color is null or p.colors ilike '%' || v_color || '%')
        and (v_attempt >= 1 or v_size is null or p.sizes ~* ('(^|,)' || v_size || '(,|$)'))
        and (v_attempt >= 1 or v_max is null or p.price_yer <= v_max)
        and (v_attempt >= 1 or v_min is null or p.price_yer >= v_min)
      order by
        case when v_sort = 'price' then p.price_yer end asc nulls last,
        case when v_sort = 'popular' then p.sales_count end desc nulls last,
        p.is_featured desc,
        p.average_rating desc nulls last,
        p.created_at desc
      limit 4
    ) t;

    exit when v_count > 0;
    v_attempt := v_attempt + 1;
  end loop;

  select min(p.price_yer) into v_min_price from public.products p join public.workspaces w on w.id = p.store_id where p.is_published and w.status = 'active' and w.workspace_type = 'store';

  if v_count = 0 then
    v_reply := 'لم أجد قطعة مطابقة الآن. جرّب ميزانية أعلى قليلًا أو اذكر النوع فقط (فستان، حذاء، شنطة).';
  elsif v_attempt > 0 then
    v_reply := 'لم أجد مطابقة تمامًا لطلبك، لكن هذه أقرب ' || v_count || ' قطعة' ||
               case when v_noun_label is not null then ' من ' || v_noun_label else '' end ||
               '. السعر يبدأ من ' || to_char((v_products->0->>'price_yer')::bigint, 'FM999G999') || ' ر.ي.' ||
               ' يمكنك تعديل الميزانية أو المقاس لأدق نتيجة.';
  else
    v_reply := 'وجدت لك ' || v_count || ' قطعة';
    if v_noun_label is not null then
      v_reply := v_reply || ' (' || v_noun_label || ')';
    elsif v_type is not null then
      v_reply := v_reply || ' من قسم ' ||
        case v_type when 'clothing' then 'الملابس' when 'shoes' then 'الأحذية'
                    when 'bags' then 'الحقائب' else 'الإكسسوارات' end;
    end if;
    if v_color is not null then v_reply := v_reply || ' باللون ' || v_color; end if;
    if v_size is not null then v_reply := v_reply || ' مقاس ' || v_size; end if;
    if v_max is not null then v_reply := v_reply || ' تحت ' || to_char(v_max, 'FM999G999') || ' ر.ي'; end if;
    if v_min is not null then v_reply := v_reply || ' فوق ' || to_char(v_min, 'FM999G999') || ' ر.ي'; end if;
    v_reply := v_reply || '. السعر يبدأ من ' || to_char((v_products->0->>'price_yer')::bigint, 'FM999G999') ||
               ' ر.ي، والدفع عند الاستلام مع شحن حسب مدينتك.';
  end if;

  v_chips := jsonb_build_array(
    case when v_type is distinct from 'shoes' then 'أحذية مقاس 41' else 'ملابس نسائية' end,
    case when v_type is distinct from 'bags' then 'شنطة سوداء' else 'فستان مناسبات' end,
    'الأكثر مبيعًا'
  );

  return jsonb_build_object(
    'reply', v_reply,
    'intent', 'search',
    'products', v_products,
    'chips', v_chips,
    'filters', jsonb_build_object(
      'type', v_type, 'gender', v_gender, 'color', v_color,
      'size', v_size, 'max', v_max, 'min', v_min, 'sort', v_sort, 'noun', v_noun
    )
  );
end;
$function$


CREATE OR REPLACE FUNCTION public.zy_category_counts()
 RETURNS TABLE(category_id uuid, product_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select p.category_id, count(*)::bigint
  from public.products p
  join public.workspaces w on w.id=p.store_id
  where p.is_published and w.status='active' and w.workspace_type='store'
    and p.category_id is not null
  group by p.category_id;
$function$


CREATE OR REPLACE FUNCTION public.zy_report_app_event(p_kind text, p_app_version text DEFAULT NULL::text, p_android_version text DEFAULT NULL::text, p_device text DEFAULT NULL::text, p_message text DEFAULT NULL::text, p_stack text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if p_kind is null or p_kind not in ('crash','launch') then
    return;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('zy_report_app_event:global-rate-limit:v1',0)
  );

  if (
    select count(*) from public.app_crash_reports
     where created_at > now()-interval '1 minute'
  ) >= 120 then
    return;
  end if;

  if v_uid is not null and (
    select count(*) from public.app_crash_reports
     where user_id=v_uid and created_at > now()-interval '1 hour'
  ) >= 40 then
    return;
  end if;

  insert into public.app_crash_reports(
    kind,app_version,android_version,device,message,stack,user_id
  )
  values(
    p_kind,
    left(coalesce(p_app_version,''),40),
    left(coalesce(p_android_version,''),40),
    left(coalesce(p_device,''),80),
    left(coalesce(p_message,''),500),
    left(coalesce(p_stack,''),8000),
    v_uid
  );
end;
$function$


-- Generated from live PostgreSQL catalogs for Supabase project cceszlvajepbwfqfzphj.
-- Snapshot date: 2026-12-16
-- Functions 201–215 of 215; sorted by schema, name, and identity arguments.
-- This is a source snapshot, not a complete database restore migration.
-- It requires referenced schemas, types, tables, roles, extensions, and grants to exist first.

-- public.zy_set_product_size_chart(p_product_id uuid, p_size_chart jsonb)
CREATE OR REPLACE FUNCTION public.zy_set_product_size_chart(p_product_id uuid, p_size_chart jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_store uuid;
  v_cols jsonb;
  v_rows jsonb;
  v_i integer;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  select store_id into v_store from public.products where id = p_product_id;
  if v_store is null then raise exception 'product not found'; end if;
  if not (private.is_platform_admin() or private.has_workspace_permission(v_store, 'products.manage')) then
    raise exception 'product management permission required' using errcode = '42501';
  end if;

  if p_size_chart is null or p_size_chart = 'null'::jsonb then
    update public.products set size_chart = null, updated_at = now() where id = p_product_id;
    return true;
  end if;

  if jsonb_typeof(p_size_chart) <> 'object' then
    raise exception 'size chart must be an object with columns and rows';
  end if;
  v_cols := p_size_chart -> 'columns';
  v_rows := p_size_chart -> 'rows';
  if jsonb_typeof(v_cols) <> 'array' or jsonb_typeof(v_rows) <> 'array' then
    raise exception 'size chart needs columns[] and rows[][]';
  end if;
  if jsonb_array_length(v_cols) = 0 or jsonb_array_length(v_cols) > 12 then
    raise exception 'size chart must have 1..12 columns';
  end if;
  if jsonb_array_length(v_rows) = 0 or jsonb_array_length(v_rows) > 30 then
    raise exception 'size chart must have 1..30 rows';
  end if;

  -- كل خلية نصّية، وكل صف بنفس عدد الأعمدة
  for v_i in 0 .. jsonb_array_length(v_rows) - 1 loop
    if jsonb_typeof(v_rows -> v_i) <> 'array' then
      raise exception 'size chart row % is not a list', v_i + 1;
    end if;
    if jsonb_array_length(v_rows -> v_i) <> jsonb_array_length(v_cols) then
      raise exception 'size chart row % has % cells instead of %',
        v_i + 1, jsonb_array_length(v_rows -> v_i), jsonb_array_length(v_cols);
    end if;
  end loop;

  update public.products
     set size_chart = jsonb_build_object('columns', v_cols, 'rows', v_rows),
         updated_at = now()
   where id = p_product_id;
  return true;
end;
$function$


-- public.zy_shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint)
CREATE OR REPLACE FUNCTION public.zy_shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select public.zy_shipping_quote(p_store_id, p_city, p_subtotal, '');
$function$


-- public.zy_shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint, p_district text)
CREATE OR REPLACE FUNCTION public.zy_shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint, p_district text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select private.shipping_quote(p_store_id, p_city, p_subtotal, p_district)
    || jsonb_build_object('city', coalesce(p_city, ''), 'district', coalesce(p_district, ''));
$function$


-- public.zy_store_coupons(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_store_coupons(p_workspace_id uuid)
 RETURNS TABLE(id uuid, code text, discount_percent numeric, max_discount_yer bigint, min_subtotal_yer bigint, usage_limit integer, used_count integer, ends_at timestamp with time zone, is_active boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (private.is_platform_admin() or private.has_workspace_permission(p_workspace_id, 'offers.view')) then
    raise exception 'offers permission required' using errcode = '42501';
  end if;
  return query
    select c.id, c.code, c.discount_percent, c.max_discount_yer,
           c.min_subtotal_yer, coalesce(c.usage_limit, 0), c.used_count, c.ends_at, c.is_active
    from public.coupons c
    where c.workspace_id = p_workspace_id
    order by c.created_at desc;
end;
$function$


-- public.zy_store_payment_proofs(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_store_payment_proofs(p_workspace_id uuid)
 RETURNS TABLE(proof_id uuid, order_id uuid, order_number text, customer_name text, customer_phone text, amount_yer bigint, method text, reference text, image_path text, status text, review_note text, created_at timestamp with time zone, order_total bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not (
    private.is_platform_admin()
    or private.has_workspace_permission(p_workspace_id, 'orders.manage')
    or private.has_workspace_permission(p_workspace_id, 'orders.view')
  ) then
    raise exception 'لا تملك صلاحية عرض إيصالات هذا المتجر.';
  end if;
  return query
  select pp.id, pp.order_id, coalesce(o.order_number, ''),
         coalesce(o.shipping_address ->> 'recipient_name', ''),
         coalesce(o.shipping_address ->> 'phone', ''),
         pp.amount_yer, coalesce(pp.method, ''), coalesce(pp.reference, ''),
         pp.image_path, pp.status, coalesce(pp.review_note, ''), pp.created_at,
         coalesce(o.total_yer, 0)
    from public.payment_proofs pp
    left join public.orders o on o.id = pp.order_id
   where pp.store_id = p_workspace_id
   order by (pp.status = 'pending') desc, pp.created_at desc
   limit 100;
end;
$function$


-- public.zy_store_returns(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_store_returns(p_workspace_id uuid)
 RETURNS TABLE(return_id uuid, order_id uuid, order_number text, store_name text, customer_name text, status text, reason text, refund_amount_yer bigint, refund_status text, requested_at timestamp with time zone, customer_note text, review_note text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (private.is_platform_admin() or private.has_workspace_permission(p_workspace_id, 'orders.manage')) then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  return query
    select r.id, r.order_id, coalesce(o.order_number, ''), coalesce(w.name, ''),
           coalesce(p.display_name, p.phone, 'زبون'),
           r.status, coalesce(r.reason, ''), coalesce(r.refund_amount_yer, 0),
           coalesce(r.refund_status, 'pending'), r.requested_at,
           coalesce(r.customer_note, ''), coalesce(r.review_note, '')
    from public.order_returns r
    left join public.orders o on o.id = r.order_id
    left join public.workspaces w on w.id = r.store_id
    left join public.profiles p on p.id = r.user_id
    where r.store_id = p_workspace_id
    order by r.requested_at desc
    limit 200;
end;
$function$


-- public.zy_store_reviews(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_store_reviews(p_workspace_id uuid)
 RETURNS TABLE(review_id uuid, product_id uuid, product_name text, reviewer text, rating integer, review_text text, images jsonb, merchant_reply text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not (
    private.is_platform_admin()
    or private.has_workspace_permission(p_workspace_id, 'products.manage')
    or private.has_workspace_permission(p_workspace_id, 'orders.manage')
  ) then
    raise exception 'لا تملك صلاحية عرض تقييمات هذا المتجر.';
  end if;
  return query
  select r.id, r.product_id, pr.name_ar::text,
         coalesce(nullif(split_part(coalesce(pf.display_name, ''), ' ', 1), ''), 'عميل')::text,
         r.rating::integer, r.review_text::text, coalesce(r.images, '[]'::jsonb)::jsonb,
         coalesce(r.merchant_reply, '')::text, r.created_at
    from public.reviews r
    join public.products pr on pr.id = r.product_id
    left join public.profiles pf on pf.id = r.user_id
   where pr.store_id = p_workspace_id
     and r.is_published = true
   order by r.created_at desc
   limit 100;
end;
$function$


-- public.zy_store_shipping_zones(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_store_shipping_zones(p_workspace_id uuid)
 RETURNS TABLE(id uuid, city text, district text, fee_yer bigint, days_min integer, days_max integer, is_active boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (private.is_platform_admin() or private.has_workspace_permission(p_workspace_id, 'orders.manage')) then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  return query
    select z.id, z.city, z.district, z.fee_yer,
           coalesce(z.days_min, 0)::integer, coalesce(z.days_max, 0)::integer, z.is_active
    from public.shipping_zones z
    where z.workspace_id = p_workspace_id
    order by z.city, z.district;
end;
$function$


-- public.zy_submit_payment_proof(p_order_id uuid, p_amount_yer bigint, p_method text, p_reference text, p_image_path text)
CREATE OR REPLACE FUNCTION public.zy_submit_payment_proof(p_order_id uuid, p_amount_yer bigint, p_method text DEFAULT 'bank_transfer'::text, p_reference text DEFAULT ''::text, p_image_path text DEFAULT ''::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_pending integer := 0;
  v_approved integer := 0;
  v_paid bigint := 0;
  v_total bigint := 0;
begin
  if v_uid is null then
    raise exception 'سجّل الدخول أولًا.' using errcode = '42501';
  end if;

  select * into v_order
    from public.orders
   where id = p_order_id and user_id = v_uid
   for update;
  if not found then
    raise exception 'الطلب غير موجود.';
  end if;
  if v_order.store_id is null then
    raise exception 'الطلب غير مرتبط بمتجر.';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'لا يمكن رفع إيصال لطلب ملغى.';
  end if;

  if coalesce(p_method, '') not in ('bank_transfer', 'cash_on_delivery') then
    raise exception 'طريقة دفع غير مدعومة.';
  end if;
  if p_amount_yer is null or p_amount_yer <= 0 then
    raise exception 'المبلغ يجب أن يكون أكبر من صفر.';
  end if;
  if p_image_path is null
     or p_image_path not like (v_uid::text || '/' || p_order_id::text || '/%') then
    raise exception 'مسار صورة الإيصال غير صالح.';
  end if;

  v_total := coalesce(
    v_order.total_yer,
    coalesce(v_order.subtotal_yer, 0)
      - coalesce(v_order.discount_yer, 0)
      + coalesce(v_order.shipping_yer, 0)
  );

  select coalesce(sum(p.amount_yer), 0)
    into v_paid
    from public.order_payments p
   where p.order_id = p_order_id
     and p.status = 'collected';

  if v_paid >= v_total then
    raise exception 'تم سداد إجمالي الطلب بالفعل.';
  end if;
  if v_paid + p_amount_yer > v_total then
    raise exception 'المبلغ أكبر من المتبقي على الطلب.';
  end if;

  select count(*) filter (where status = 'pending'),
         count(*) filter (where status = 'approved')
    into v_pending, v_approved
    from public.payment_proofs
   where order_id = p_order_id;

  if v_approved > 0 then
    raise exception 'تم تأكيد دفع هذا الطلب مسبقًا.';
  end if;
  if v_pending > 0 then
    raise exception 'لديك إيصال قيد المراجعة بالفعل.';
  end if;

  insert into public.payment_proofs(
    order_id, user_id, store_id, amount_yer, method, reference, image_path, status
  )
  values (
    p_order_id, v_uid, v_order.store_id, p_amount_yer, p_method,
    coalesce(btrim(p_reference), ''), p_image_path, 'pending'
  );

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (
    v_uid, v_order.store_id, 'payment_proof.submitted', 'order', p_order_id,
    jsonb_build_object('amount_yer', p_amount_yer, 'method', p_method)
  );

  return 'تم إرسال الإيصال. سيتم مراجعته وتحديث حالة الدفع.';
end;
$function$


-- public.zy_submit_review(p_product_id uuid, p_rating integer, p_text text, p_images jsonb)
CREATE OR REPLACE FUNCTION public.zy_submit_review(p_product_id uuid, p_rating integer, p_text text DEFAULT ''::text, p_images jsonb DEFAULT '[]'::jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_order uuid;
  v_uid uuid := (select auth.uid());
  v_images jsonb := coalesce(p_images, '[]'::jsonb);
begin
  if v_uid is null then
    raise exception 'سجّل الدخول لتقييم المنتج.' using errcode = '42501';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'التقييم يجب أن يكون من ١ إلى ٥ نجوم.';
  end if;
  if p_text is not null and length(p_text) > 2000 then
    raise exception 'نص التقييم طويل جدًا (الحد ٢٠٠٠ حرف).';
  end if;
  if jsonb_typeof(v_images) <> 'array' then
    raise exception 'صور التقييم غير صالحة.';
  end if;
  if jsonb_array_length(v_images) > 3 then
    raise exception 'يمكن إرفاق ٣ صور كحد أقصى للتقييم.';
  end if;
  if exists (
    select 1
      from jsonb_array_elements_text(v_images) e
     where e not like '%/storage/v1/object/public/review-media/%'
  ) then
    raise exception 'روابط صور التقييم غير صالحة.';
  end if;
  if not exists (
    select 1 from public.products where id = p_product_id
  ) then
    raise exception 'المنتج غير موجود.';
  end if;

  -- A verified review is only allowed after the customer has received the order.
  select o.id
    into v_order
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
   where o.user_id = v_uid
     and oi.product_id = p_product_id
     and o.status = 'delivered'
   order by o.created_at desc
   limit 1;

  if v_order is null then
    raise exception 'التقييم متاح بعد استلام الطلب فقط.';
  end if;

  insert into public.reviews(
    user_id, product_id, order_id, rating, review_text, is_published, images
  )
  values (
    v_uid, p_product_id, v_order, p_rating,
    coalesce(btrim(p_text), ''), true, v_images
  )
  on conflict (user_id, product_id, order_id)
  do update
     set rating = excluded.rating,
         review_text = excluded.review_text,
         images = excluded.images,
         created_at = now();

  return 'شكرًا لتقييمك.';
end;
$function$


-- public.zy_subscribe(p_plan_code text)
CREATE OR REPLACE FUNCTION public.zy_subscribe(p_plan_code text)
 RETURNS TABLE(status text, trial_ends_at timestamp with time zone, ends_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_user uuid := auth.uid();
    v_plan public.subscription_plans%rowtype;
    v_start timestamptz := now();
    v_trial_end timestamptz;
    v_end timestamptz;
    v_status text;
begin
  perform private.assert_registered_user();
    if v_user is null then
        raise exception 'سجّل الدخول لبدء الاشتراك.';
    end if;

    select * into v_plan
    from public.subscription_plans
    where code = p_plan_code and is_active;

    if not found then
        raise exception 'الخطة المطلوبة غير متاحة.';
    end if;

    if exists (
        select 1 from public.account_subscriptions s
        where s.user_id = v_user and s.status in ('trialing', 'active')
    ) then
        raise exception 'لديك اشتراك قائم بالفعل. ألغِه قبل الاشتراك في خطة أخرى.';
    end if;

    v_trial_end := case when v_plan.trial_days > 0
        then v_start + make_interval(days => v_plan.trial_days)
        else null end;
    v_end := v_start + make_interval(days => v_plan.interval_days + v_plan.trial_days);
    v_status := case when v_trial_end is not null then 'trialing' else 'active' end;

    insert into public.account_subscriptions (user_id, plan_code, status, started_at, trial_ends_at, ends_at)
    values (v_user, v_plan.code, v_status, v_start, v_trial_end, v_end);

    return query select v_status, v_trial_end, v_end;
end;
$function$


-- public.zy_unread_notifications()
CREATE OR REPLACE FUNCTION public.zy_unread_notifications()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select count(*)::int from public.notifications n
  where n.user_id = (select auth.uid()) and n.is_read = false;
$function$


-- public.zy_update_member_role(p_membership_id uuid, p_member_role text, p_status text)
CREATE OR REPLACE FUNCTION public.zy_update_member_role(p_membership_id uuid, p_member_role text DEFAULT NULL::text, p_status text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_m public.workspace_members%rowtype; v_email text;
begin
  select * into v_m from public.workspace_members where id = p_membership_id;
  if not found then raise exception 'العضوية غير موجودة.'; end if;
  if not public.zy_can_manage_team(v_m.workspace_id) then
    raise exception 'لا تملك صلاحية إدارة فريق هذا المتجر.';
  end if;
  if v_m.member_role = 'owner' then
    raise exception 'لا يمكن تعديل دور مالك المتجر من هنا.';
  end if;
  if p_member_role is not null and p_member_role not in
     ('manager','sales_manager','sales_employee','marketing_manager','marketing_employee') then
    raise exception 'دور عضو غير صالح: %', p_member_role;
  end if;
  if p_status is not null and p_status not in ('pending','active','suspended','removed') then
    raise exception 'حالة عضوية غير صالحة: %', p_status;
  end if;
  if v_m.user_id = (select auth.uid()) and p_status = 'removed' then
    raise exception 'لا يمكنك إزالة عضويتك بنفسك.';
  end if;

  update public.workspace_members
     set member_role = coalesce(p_member_role, member_role),
         status = coalesce(p_status, status)
   where id = p_membership_id;

  select p.email into v_email from public.profiles p where p.id = v_m.user_id;
  return 'حُدّث العضو ' || coalesce(v_email, '');
end;
$function$


-- public.zy_update_product(p_product_id uuid, p_name_ar text, p_description_ar text, p_price_yer bigint, p_compare_at_price_yer bigint, p_stock_quantity integer, p_category_id uuid, p_brand text, p_is_published boolean, p_is_featured boolean, p_images text[])
CREATE OR REPLACE FUNCTION public.zy_update_product(p_product_id uuid, p_name_ar text DEFAULT NULL::text, p_description_ar text DEFAULT NULL::text, p_price_yer bigint DEFAULT NULL::bigint, p_compare_at_price_yer bigint DEFAULT NULL::bigint, p_stock_quantity integer DEFAULT NULL::integer, p_category_id uuid DEFAULT NULL::uuid, p_brand text DEFAULT NULL::text, p_is_published boolean DEFAULT NULL::boolean, p_is_featured boolean DEFAULT NULL::boolean, p_images text[] DEFAULT NULL::text[])
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_store uuid; v_name text; v_archived timestamptz; v_stock integer;
begin
  select store_id, archived_at, stock_quantity into v_store, v_archived, v_stock
    from public.products where id = p_product_id;
  if v_store is null then raise exception 'المنتج غير موجود.'; end if;
  if not private.can_manage_product(v_store) then
    raise exception 'لا تملك صلاحية تعديل هذا المنتج.';
  end if;

  if p_name_ar is not null and length(btrim(p_name_ar)) < 3 then
    raise exception 'اسم المنتج قصير جدًا.';
  end if;
  if p_price_yer is not null and p_price_yer < 0 then
    raise exception 'السعر لا يكون سالبًا.';
  end if;
  if p_stock_quantity is not null and p_stock_quantity < 0 then
    raise exception 'المخزون لا يكون سالبًا.';
  end if;
  if p_is_featured is not null and not private.is_platform_admin() then
    raise exception 'تمييز المنتجات من صلاحية مدير المنصة فقط.';
  end if;
  if p_stock_quantity is not null and p_stock_quantity is distinct from v_stock
     and exists (select 1 from public.product_variants v
                 where v.product_id = p_product_id and v.is_active) then
    raise exception 'مخزون هذا المنتج يُدار حسب المقاس واللون: عدّله من المتغيّرات.';
  end if;
  if v_archived is not null and p_is_published is true then
    raise exception 'المنتج مؤرشف: استرجعه أولاً.';
  end if;

  update public.products set
    name_ar              = coalesce(nullif(btrim(p_name_ar), ''), name_ar),
    description_ar       = coalesce(p_description_ar, description_ar),
    price_yer            = coalesce(p_price_yer, price_yer),
    compare_at_price_yer = coalesce(p_compare_at_price_yer, compare_at_price_yer),
    stock_quantity       = coalesce(p_stock_quantity, stock_quantity),
    category_id          = coalesce(p_category_id, category_id),
    brand                = coalesce(p_brand, brand),
    is_published         = coalesce(p_is_published, is_published),
    is_featured          = coalesce(p_is_featured, is_featured),
    images               = coalesce(p_images, images),
    updated_at           = now()
  where id = p_product_id
  returning name_ar into v_name;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (auth.uid(), v_store, 'product.updated', 'product', p_product_id, '{}'::jsonb);

  return 'تم تحديث المنتج: ' || v_name;
end $function$


-- public.zy_update_store(p_workspace_id uuid, p_name text, p_city text, p_status text, p_logo_url text)
CREATE OR REPLACE FUNCTION public.zy_update_store(p_workspace_id uuid, p_name text DEFAULT NULL::text, p_city text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_logo_url text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_name text;
  v_owner uuid;
begin
  select owner_user_id
    into v_owner
    from public.workspaces
   where id = p_workspace_id;

  if v_owner is null then
    raise exception 'المتجر غير موجود.';
  end if;

  if not (
    v_owner = (select auth.uid())
    or private.has_platform_permission('platform.merchants.approve')
  ) then
    raise exception 'لا تملك صلاحية تعديل هذا المتجر.';
  end if;

  -- Store owners may edit their store profile, but cannot self-approve,
  -- suspend, close, or otherwise change the store lifecycle status.
  if p_status is not null
     and not private.has_platform_permission('platform.merchants.approve') then
    raise exception 'تغيير حالة المتجر يتطلب صلاحية اعتماد التجار والمتاجر من إدارة المنصة.';
  end if;

  if p_status is not null
     and p_status not in ('active', 'pending', 'suspended', 'closed') then
    raise exception 'حالة متجر غير صالحة: %', p_status;
  end if;

  if p_name is not null
     and (length(btrim(p_name)) < 2 or length(btrim(p_name)) > 120) then
    raise exception 'اسم المتجر يجب أن يكون بين حرفين و120 حرفًا.';
  end if;

  update public.workspaces
     set name = coalesce(nullif(btrim(p_name), ''), name),
         city = coalesce(nullif(btrim(p_city), ''), city),
         status = coalesce(p_status, status),
         logo_url = coalesce(p_logo_url, logo_url),
         updated_at = now()
   where id = p_workspace_id
  returning name into v_name;

  return 'تم تحديث المتجر: ' || v_name;
end;
$function$


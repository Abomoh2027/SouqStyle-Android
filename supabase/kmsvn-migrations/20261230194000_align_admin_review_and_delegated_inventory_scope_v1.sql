CREATE OR REPLACE FUNCTION private.get_store_inventory(p_store uuid)
RETURNS TABLE(
  product_id uuid,
  store_id uuid,
  name text,
  name_en text,
  sku text,
  barcode text,
  price numeric,
  stock integer,
  low_stock_threshold integer,
  is_active boolean,
  variants jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','extensions'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول';
  END IF;

  IF NOT (
    private.has_store_permission(p_store,'inventory.manage')
    OR private.is_admin()
  ) THEN
    RAISE EXCEPTION 'غير مصرّح لك بعرض مخزون هذا المتجر' USING ERRCODE='42501';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.store_id,
    p.name,
    p.name_en,
    p.sku,
    p.barcode,
    p.price,
    p.stock,
    p.low_stock_threshold,
    p.is_active,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id',v.id,
            'sku',v.sku,
            'barcode',v.barcode,
            'size_code',v.size_code,
            'color_code',v.color_code,
            'stock',v.stock,
            'price_override',v.price_override,
            'is_active',v.is_active
          )
          ORDER BY v.created_at,v.id
        )
        FROM public.product_variants v
        WHERE v.product_id=p.id AND NOT v.is_deleted
      ),
      '[]'::jsonb
    )
  FROM public.products p
  WHERE p.store_id=p_store AND NOT p.is_deleted
  ORDER BY p.created_at DESC,p.id;
END;
$function$;

-- Align delegated account review with system administrator full access.
CREATE OR REPLACE FUNCTION private.review_account_request_impl(
  p_request uuid,
  p_approve boolean,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','extensions'
AS $function$
DECLARE
  v_req public.account_requests%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_role public.user_role;
  v_plan text;
  v_audience text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok',false,'error','auth_required');
  END IF;
  IF NOT (private.is_admin() OR private.has_system_permission('accounts.review')) THEN
    RETURN jsonb_build_object('ok',false,'error','not_authorized');
  END IF;
  SELECT * INTO v_req FROM public.account_requests WHERE id=p_request FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','request_not_found'); END IF;
  IF v_req.status<>'pending' THEN RETURN jsonb_build_object('ok',false,'error','already_reviewed'); END IF;
  IF NOT p_approve THEN
    UPDATE public.account_requests SET status='rejected',reviewed_by=auth.uid(),reviewed_at=now(),note=coalesce(p_note,note) WHERE id=p_request;
    INSERT INTO public.account_messages(user_id,channel,kind,body)
    SELECT p.id,'email','rejected','نعتذر، لم يُعتمد طلب التسجيل. '||coalesce(p_note,'')
    FROM public.profiles p WHERE lower(p.email)=lower(v_req.email) AND NOT p.is_developer
    ORDER BY p.created_at DESC LIMIT 1;
    RETURN jsonb_build_object('ok',true,'approved',false);
  END IF;
  SELECT * INTO v_profile FROM public.profiles
  WHERE lower(email)=lower(v_req.email) ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','no_account'); END IF;
  IF v_profile.is_developer THEN RETURN jsonb_build_object('ok',false,'error','developer_account_protected'); END IF;
  IF v_profile.is_deleted THEN RETURN jsonb_build_object('ok',false,'error','deleted_account_protected'); END IF;
  v_role:=CASE lower(coalesce(v_req.role,'customer'))
    WHEN 'merchant' THEN 'merchant'::public.user_role
    WHEN 'marketer' THEN 'marketer'::public.user_role
    ELSE 'customer'::public.user_role END;
  v_audience:=CASE WHEN v_role='merchant' THEN 'merchant' WHEN v_role='marketer' THEN 'marketer' ELSE 'customer' END;
  SELECT code INTO v_plan FROM public.billing_plans WHERE audience=v_audience AND is_active ORDER BY sort_order LIMIT 1;
  PERFORM set_config('app.auth_profile_sync','on',true);
  UPDATE public.profiles SET
    full_name=coalesce(nullif(v_req.full_name,''),full_name),
    phone=coalesce(nullif(v_req.phone,''),phone),
    role=v_role,status='active',is_deleted=false,is_verified=true,
    reviewed_by=auth.uid(),reviewed_at=now(),
    trial_started_at=coalesce(trial_started_at,now()),
    trial_ends_at=coalesce(trial_ends_at,coalesce(trial_started_at,now())+interval '30 days')
  WHERE id=v_profile.id;
  PERFORM set_config('app.auth_profile_sync','off',true);
  UPDATE public.user_subscriptions SET status='expired',updated_at=now()
  WHERE user_id=v_profile.id AND status IN ('trial','active');
  IF v_plan IS NOT NULL THEN
    INSERT INTO public.user_subscriptions(user_id,plan_code,status,starts_at,ends_at)
    SELECT v_profile.id,v_plan,'trial',coalesce(p.trial_started_at,now()),coalesce(p.trial_ends_at,now()+interval '30 days')
    FROM public.profiles p WHERE p.id=v_profile.id;
  END IF;
  UPDATE public.account_requests SET status='approved',reviewed_by=auth.uid(),reviewed_at=now(),note=coalesce(p_note,note) WHERE id=p_request;
  INSERT INTO public.system_account_audit(changed_by,target_user_id,action_code,old_profile,new_profile)
  VALUES(auth.uid(),v_profile.id,'approve_registration',to_jsonb(v_profile),(SELECT to_jsonb(p) FROM public.profiles p WHERE p.id=v_profile.id));
  INSERT INTO public.account_messages(user_id,channel,recipient,kind,body)
  SELECT id,CASE WHEN phone IS NOT NULL THEN 'whatsapp' ELSE 'email' END,coalesce(phone,email),'approved',
         'تم تفعيل حسابك في منصة زِيّ. يمكنك استخدام النسخة التجريبية مجاناً لمدة 30 يوماً.'
  FROM public.profiles WHERE id=v_profile.id;
  RETURN jsonb_build_object('ok',true,'approved',true,'profile_id',v_profile.id,
    'account_type_ar',CASE v_role WHEN 'merchant' THEN 'تاجر أو بائع' WHEN 'marketer' THEN 'مسوّق' ELSE 'عميل أو مشتري' END,'trial_days',30);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('app.auth_profile_sync','off',true);
  RAISE;
END;
$function$;

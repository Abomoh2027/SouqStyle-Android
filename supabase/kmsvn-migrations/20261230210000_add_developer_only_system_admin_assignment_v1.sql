CREATE OR REPLACE FUNCTION private.set_system_admin_role_impl(
  p_user_id uuid,
  p_enable boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private','extensions'
AS $function$
DECLARE
  v_target public.profiles%ROWTYPE;
  v_new_role public.user_role;
  v_new jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT private.is_developer() THEN
    RAISE EXCEPTION 'هذه العملية متاحة لمطور النظام فقط' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL THEN RAISE EXCEPTION 'معرّف الحساب مطلوب'; END IF;
  IF p_user_id=auth.uid() AND NOT coalesce(p_enable,false) THEN
    RAISE EXCEPTION 'لا يمكن للمطور سحب صلاحيات المطور الخاصة به من هذه الواجهة';
  END IF;
  SELECT * INTO v_target FROM public.profiles WHERE id=p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'الحساب غير موجود'; END IF;
  IF v_target.is_developer THEN
    RAISE EXCEPTION 'حساب المطور محمي ولا يمكن تغييره من إدارة مديري النظام';
  END IF;
  IF coalesce(p_enable,true) THEN
    IF v_target.status<>'active' OR v_target.is_deleted THEN
      RAISE EXCEPTION 'يجب اعتماد الحساب وتفعيله قبل تعيينه مدير نظام';
    END IF;
    IF NOT (v_target.email_verified OR v_target.is_verified) THEN
      RAISE EXCEPTION 'يجب توثيق البريد الإلكتروني للحساب قبل منحه صلاحيات مدير النظام';
    END IF;
    PERFORM set_config('app.auth_profile_sync','on',true);
    UPDATE public.profiles SET role='admin',updated_at=now() WHERE id=p_user_id;
    PERFORM set_config('app.auth_profile_sync','off',true);
    INSERT INTO public.system_user_permissions(user_id,permission_code,granted_by)
    VALUES(p_user_id,'system.admin.full',auth.uid())
    ON CONFLICT(user_id,permission_code)
    DO UPDATE SET granted_by=auth.uid(),created_at=now();
    SELECT to_jsonb(p) INTO v_new FROM public.profiles p WHERE p.id=p_user_id;
    INSERT INTO public.system_account_audit(changed_by,target_user_id,action_code,old_profile,new_profile)
    VALUES(auth.uid(),p_user_id,'grant_system_admin',to_jsonb(v_target),v_new);
    RETURN jsonb_build_object('ok',true,'enabled',true,'user_id',p_user_id);
  END IF;
  DELETE FROM public.system_user_permissions WHERE user_id=p_user_id;
  IF EXISTS (SELECT 1 FROM public.stores s WHERE s.owner_id=p_user_id AND s.is_active AND NOT s.is_deleted) THEN
    v_new_role:='merchant';
  ELSE
    v_new_role:='customer';
  END IF;
  PERFORM set_config('app.auth_profile_sync','on',true);
  UPDATE public.profiles SET role=v_new_role,updated_at=now() WHERE id=p_user_id;
  PERFORM set_config('app.auth_profile_sync','off',true);
  SELECT to_jsonb(p) INTO v_new FROM public.profiles p WHERE p.id=p_user_id;
  INSERT INTO public.system_account_audit(changed_by,target_user_id,action_code,old_profile,new_profile)
  VALUES(auth.uid(),p_user_id,'revoke_system_admin',to_jsonb(v_target),v_new);
  RETURN jsonb_build_object('ok',true,'enabled',false,'user_id',p_user_id,'new_role',v_new_role::text);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('app.auth_profile_sync','off',true);
  RAISE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_system_admin_role(
  p_user_id uuid,
  p_enable boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE sql
SET search_path TO ''
AS $function$
  SELECT private.set_system_admin_role_impl($1,$2);
$function$;

REVOKE ALL ON FUNCTION public.set_system_admin_role(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_system_admin_role(uuid,boolean) TO authenticated;

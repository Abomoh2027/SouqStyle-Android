CREATE OR REPLACE FUNCTION private.add_store_member(
  p_store uuid,
  p_email text,
  p_member_role text,
  p_permissions text[] DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private'
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_admin boolean;
  v_user uuid;
  v_profile_role public.user_role;
  v_developer boolean;
  v_member uuid;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'unauthenticated' USING ERRCODE='28000';
  END IF;

  v_admin := private.is_admin();

  IF NOT (
    v_admin
    OR (private.owns_store(p_store) AND private.store_delegation_enabled(p_store))
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
  END IF;

  IF p_member_role NOT IN (
    'manager',
    'sales_manager','sales_staff',
    'marketer','marketing_manager','marketing_staff',
    'cashier','inventory','support',
    'delivery','delivery_manager','delivery_staff',
    'customer_service_manager','customer_service_staff'
  ) THEN
    RAISE EXCEPTION 'invalid_role' USING ERRCODE='22023';
  END IF;

  SELECT pr.id,pr.role,pr.is_developer
    INTO v_user,v_profile_role,v_developer
  FROM public.profiles pr
  WHERE lower(pr.email)=lower(trim(p_email))
    AND pr.status='active'
    AND NOT pr.is_deleted;

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'user_not_found' USING ERRCODE='P0002';
  END IF;

  IF v_profile_role='admin'
     OR v_developer
     OR EXISTS (
       SELECT 1 FROM public.stores s
       WHERE s.id=p_store AND s.owner_id=v_user
     ) THEN
    RAISE EXCEPTION 'invalid_user' USING ERRCODE='22023';
  END IF;

  INSERT INTO public.store_members(store_id,user_id,member_role,is_active)
  VALUES(p_store,v_user,p_member_role,true)
  ON CONFLICT(store_id,user_id)
  DO UPDATE SET
    member_role=excluded.member_role,
    is_active=true,
    is_deleted=false
  RETURNING id INTO v_member;

  PERFORM private.apply_member_permissions(v_member,p_permissions,v_actor,v_admin);
  RETURN v_member;
END;
$function$;

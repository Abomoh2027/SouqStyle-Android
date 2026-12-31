-- Revoke legacy developer elevation from any profile not present in the active allowlist.
-- Preserve ordinary system-admin accounts and their explicit scoped grants.
DO $$
BEGIN
  PERFORM set_config('app.auth_profile_sync','on',true);

  DELETE FROM public.system_user_permissions g
  USING public.profiles p
  WHERE g.user_id=p.id
    AND p.is_developer IS TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM public.developer_emails d
      WHERE d.is_active
        AND lower(d.email)=lower(p.email)
    );

  UPDATE public.profiles p
  SET role='customer'::public.user_role,
      is_developer=false,
      is_verified=false,
      status='pending',
      reviewed_by=NULL,
      reviewed_at=NULL,
      updated_at=now()
  WHERE p.is_developer IS TRUE
    AND NOT EXISTS (
      SELECT 1
      FROM public.developer_emails d
      WHERE d.is_active
        AND lower(d.email)=lower(p.email)
    );

  PERFORM set_config('app.auth_profile_sync','off',true);
END;
$$;

-- Secure KMSVN developer provisioning.
-- Only verified Auth users whose email is on the trusted developer allowlist
-- receive the protected admin/developer profile flags.
-- This migration also disables the previous global auto-confirm trigger.

INSERT INTO public.developer_emails(email,note,is_active)
VALUES (
  'eng.allessani2027@gmail.com',
  'Primary platform developer account; activation requires verified Supabase Auth email.',
  true
)
ON CONFLICT (email) DO UPDATE
SET note=EXCLUDED.note,
    is_active=true;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public'
AS $function$
DECLARE
  v_developer_allowed boolean;
  v_verified boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.developer_emails d
    WHERE lower(d.email)=lower(NEW.email)
      AND d.is_active
  ) INTO v_developer_allowed;

  v_verified := NEW.email_confirmed_at IS NOT NULL;

  PERFORM set_config('app.auth_profile_sync','on',true);

  INSERT INTO public.profiles (
    id, full_name, phone, avatar_url, email,
    role, is_verified, is_developer, email_verified, status
  ) VALUES (
    NEW.id,
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'avatar_url',
    lower(NEW.email),
    CASE WHEN v_developer_allowed AND v_verified THEN 'admin'::public.user_role
         ELSE 'customer'::public.user_role END,
    v_developer_allowed AND v_verified,
    v_developer_allowed AND v_verified,
    v_verified,
    CASE WHEN v_developer_allowed AND v_verified THEN 'active' ELSE 'pending' END
  )
  ON CONFLICT (id) DO UPDATE SET
    email=EXCLUDED.email,
    email_verified=EXCLUDED.email_verified;

  PERFORM set_config('app.auth_profile_sync','off',true);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('app.auth_profile_sync','off',true);
  RAISE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_allowlisted_developer_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public'
AS $function$
DECLARE
  v_is_allowlisted boolean;
  v_verified boolean;
BEGIN
  IF NEW.email IS NOT DISTINCT FROM OLD.email
     AND NEW.email_confirmed_at IS NOT DISTINCT FROM OLD.email_confirmed_at THEN
    RETURN NEW;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.developer_emails d
    WHERE lower(d.email)=lower(NEW.email)
      AND d.is_active
  ) INTO v_is_allowlisted;

  v_verified := NEW.email_confirmed_at IS NOT NULL;

  PERFORM set_config('app.auth_profile_sync','on',true);

  IF v_is_allowlisted AND v_verified THEN
    UPDATE public.profiles
    SET email=lower(NEW.email),
        email_verified=true,
        role='admin'::public.user_role,
        is_developer=true,
        is_verified=true,
        status='active',
        reviewed_at=coalesce(reviewed_at,now()),
        updated_at=now()
    WHERE id=NEW.id;
  ELSIF v_is_allowlisted THEN
    UPDATE public.profiles
    SET email=lower(NEW.email),
        email_verified=false,
        role='customer'::public.user_role,
        is_developer=false,
        is_verified=false,
        status='pending',
        reviewed_by=NULL,
        reviewed_at=NULL,
        updated_at=now()
    WHERE id=NEW.id;
  ELSE
    UPDATE public.profiles
    SET email=lower(NEW.email),
        email_verified=v_verified,
        role=CASE WHEN is_developer THEN 'customer'::public.user_role ELSE role END,
        is_developer=false,
        is_verified=CASE WHEN is_developer THEN false ELSE is_verified END,
        status=CASE WHEN is_developer THEN 'pending' ELSE status END,
        reviewed_by=CASE WHEN is_developer THEN NULL ELSE reviewed_by END,
        reviewed_at=CASE WHEN is_developer THEN NULL ELSE reviewed_at END,
        updated_at=now()
    WHERE id=NEW.id;
  END IF;

  PERFORM set_config('app.auth_profile_sync','off',true);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('app.auth_profile_sync','off',true);
  RAISE;
END;
$function$;

DROP TRIGGER IF EXISTS trg_auto_confirm_email ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_developer_sync ON auth.users;
CREATE TRIGGER on_auth_user_developer_sync
AFTER UPDATE OF email, email_confirmed_at ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.sync_allowlisted_developer_profile();

CREATE OR REPLACE FUNCTION public.my_system_permissions()
RETURNS TABLE(permission_code text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT sp.code
  FROM public.system_permissions sp
  WHERE sp.is_active
    AND (
      private.is_developer()
      OR EXISTS (
        SELECT 1
        FROM public.system_user_permissions g
        WHERE g.user_id = auth.uid()
          AND g.permission_code = sp.code
      )
    )
  ORDER BY sp.code;
$function$;

REVOKE ALL ON FUNCTION public.my_system_permissions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_system_permissions() TO authenticated;

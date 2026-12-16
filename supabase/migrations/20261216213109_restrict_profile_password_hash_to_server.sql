-- Keep password hashes inaccessible to browser/mobile roles.
-- The Edge Function uses the server-side service_role connection to verify
-- credentials; authenticated users only need the safe profile columns listed below.

begin;
revoke select on table public.profiles from anon, authenticated;

grant select (
  id,
  display_name,
  phone,
  preferred_currency,
  created_at,
  updated_at,
  email,
  role,
  account_status,
  is_verified,
  account_type,
  avatar_color,
  primary_workspace_id,
  created_by,
  approved_by,
  approved_at,
  last_login_at,
  must_change_password
) on table public.profiles to authenticated;

commit;

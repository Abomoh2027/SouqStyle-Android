-- Read-only verification of the profile secret-column privilege boundary.
-- Safe to execute against production; no data is modified.
begin;
select jsonb_build_object(
  'anonymous_cannot_read_password_hash',
    not has_column_privilege('anon','public.profiles','password_hash','SELECT'),
  'authenticated_cannot_read_password_hash',
    not has_column_privilege('authenticated','public.profiles','password_hash','SELECT'),
  'service_role_can_read_password_hash',
    has_column_privilege('service_role','public.profiles','password_hash','SELECT'),
  'authenticated_can_read_display_name',
    has_column_privilege('authenticated','public.profiles','display_name','SELECT'),
  'authenticated_can_read_email',
    has_column_privilege('authenticated','public.profiles','email','SELECT'),
  'authenticated_can_update_display_name',
    has_column_privilege('authenticated','public.profiles','display_name','UPDATE'),
  'authenticated_cannot_update_role',
    not has_column_privilege('authenticated','public.profiles','role','UPDATE'),
  'authenticated_cannot_update_account_status',
    not has_column_privilege('authenticated','public.profiles','account_status','UPDATE'),
  'profiles_rls_is_enabled',
    (select relrowsecurity from pg_class where oid='public.profiles'::regclass),
  'self_or_admin_read_policy_exists',
    exists(select 1 from pg_policies where schemaname='public' and tablename='profiles'
           and policyname='profiles_self_or_admin_read' and cmd='SELECT'),
  'self_update_policy_exists',
    exists(select 1 from pg_policies where schemaname='public' and tablename='profiles'
           and policyname='profiles can be updated by owner' and cmd='UPDATE')
) as profile_secret_privilege_test;
rollback;

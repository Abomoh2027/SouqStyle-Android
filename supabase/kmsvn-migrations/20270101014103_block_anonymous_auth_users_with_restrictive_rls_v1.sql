-- Distinguish permanent users from Supabase Anonymous Auth users.
-- Anonymous Auth sessions use the authenticated Postgres role, so this
-- restrictive policy blocks them from all existing authenticated-role
-- policies on exposed application tables and Storage objects.

create or replace function private.is_permanent_auth_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and u.is_anonymous is false
  );
$function$;

revoke all on function private.is_permanent_auth_user() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_permanent_auth_user() to authenticated;

do $migration$
declare
  target record;
begin
  for target in
    select distinct n.nspname as schema_name, c.relname as table_name
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'storage')
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
      and (select oid from pg_roles where rolname = 'authenticated') = any(p.polroles)
  loop
    if not exists (
      select 1
      from pg_policy p
      join pg_class c on c.oid = p.polrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = target.schema_name
        and c.relname = target.table_name
        and p.polname = 'deny_anonymous_auth_users'
    ) then
      execute format(
        'create policy %I on %I.%I as restrictive for all to authenticated using ((select private.is_permanent_auth_user())) with check ((select private.is_permanent_auth_user()))',
        'deny_anonymous_auth_users',
        target.schema_name,
        target.table_name
      );
    end if;
  end loop;
end
$migration$;

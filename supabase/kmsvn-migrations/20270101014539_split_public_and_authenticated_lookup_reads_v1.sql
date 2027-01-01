-- Keep the anonymous visitor read path separate from authenticated
-- elevated visibility, avoiding overlapping permissive SELECT policies.

alter policy ref_payment_methods_read
on public.ref_payment_methods
to anon
using (is_active and not is_deleted);

drop policy if exists ref_payment_methods_admin_read
on public.ref_payment_methods;

create policy ref_payment_methods_authenticated_read
on public.ref_payment_methods
for select
to authenticated
using (
  (is_active and not is_deleted)
  or private.is_admin()
  or private.is_developer()
);

alter policy subscription_plans_read
on public.subscription_plans
to anon
using (is_active and not is_deleted);

drop policy if exists subscription_plans_admin_read
on public.subscription_plans;

create policy subscription_plans_authenticated_read
on public.subscription_plans
for select
to authenticated
using (
  (is_active and not is_deleted)
  or private.is_admin()
  or private.is_developer()
);

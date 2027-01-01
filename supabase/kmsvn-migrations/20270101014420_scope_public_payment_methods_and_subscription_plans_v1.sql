-- Public visitors and ordinary authenticated users should see only active,
-- non-deleted reference values. Admin history visibility is added separately.

alter policy ref_payment_methods_read
on public.ref_payment_methods
using (is_active and not is_deleted);

create policy ref_payment_methods_admin_read
on public.ref_payment_methods
for select
to authenticated
using (private.is_admin() or private.is_developer());

alter policy subscription_plans_read
on public.subscription_plans
using (is_active and not is_deleted);

create policy subscription_plans_admin_read
on public.subscription_plans
for select
to authenticated
using (private.is_admin() or private.is_developer());

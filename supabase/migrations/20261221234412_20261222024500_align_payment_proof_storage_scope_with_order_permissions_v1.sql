begin;

-- Keep payment proof images private. Workspace access is resolved through the same
-- delegated orders.view helper used by table/RPC reads; platform roles need explicit grants.
drop policy if exists payment_proofs_read on storage.objects;
create policy payment_proofs_read
on storage.objects
for select
to authenticated
using (
  bucket_id = 'payment-proofs'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.orders o
      where o.id::text = (storage.foldername(objects.name))[2]
        and private.has_workspace_permission(o.store_id, 'orders.view')
    )
  )
);

-- The checkout API stores the recipient as shipping_address.name. Preserve compatibility
-- with historical recipient_name rows while preventing blank names in the store proof queue.
create or replace function public.zy_store_payment_proofs(p_workspace_id uuid)
returns table(
  proof_id uuid, order_id uuid, order_number text, customer_name text, customer_phone text,
  amount_yer bigint, method text, reference text, image_path text, status text,
  review_note text, created_at timestamptz, order_total bigint
)
language plpgsql
stable
security definer
set search_path to 'public', 'private', 'pg_temp'
as $function$
begin
  if not (
    private.is_developer()
    or (
      private.is_platform_admin()
      and (
        private.has_platform_permission('platform.orders.manage')
        or private.has_platform_permission('orders.view_all')
      )
    )
    or private.has_workspace_permission(p_workspace_id, 'orders.manage')
    or private.has_workspace_permission(p_workspace_id, 'orders.view')
  ) then
    raise exception 'لا تملك صلاحية عرض إيصالات هذا المتجر.' using errcode = '42501';
  end if;

  return query
  select pp.id,
         pp.order_id,
         coalesce(o.order_number, ''),
         coalesce(o.shipping_address ->> 'recipient_name',
                  o.shipping_address ->> 'name',
                  p.display_name, p.phone, 'زبون'),
         coalesce(o.shipping_address ->> 'phone', p.phone, ''),
         pp.amount_yer,
         coalesce(pp.method, ''),
         coalesce(pp.reference, ''),
         pp.image_path,
         pp.status,
         coalesce(pp.review_note, ''),
         pp.created_at,
         coalesce(o.total_yer, 0)
    from public.payment_proofs pp
    left join public.orders o on o.id = pp.order_id
    left join public.profiles p on p.id = pp.user_id
   where pp.store_id = p_workspace_id
   order by (pp.status = 'pending') desc, pp.created_at desc
   limit 100;
end;
$function$;

revoke all on function public.zy_store_payment_proofs(uuid) from public, anon;
grant execute on function public.zy_store_payment_proofs(uuid) to authenticated, service_role;

commit;
-- Public product variants must obey the same product and store visibility
-- requirements as the public product catalog.

alter policy variants_public_read
on public.product_variants
using (
  is_active
  and not is_deleted
  and exists (
    select 1
    from public.products p
    join public.stores s on s.id = p.store_id
    where p.id = product_variants.product_id
      and p.is_active
      and not p.is_deleted
      and s.is_active
      and not s.is_deleted
  )
);

-- Visitors need to read public product media only. Storage metadata writes
-- remain restricted by the Storage RLS policies.
revoke all on table storage.objects from anon;
grant select on table storage.objects to anon;

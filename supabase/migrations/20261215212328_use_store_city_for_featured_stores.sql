-- 2026-12-15 21:23:28 UTC: Avoid exposing a store owner's personal address city in featured-store listings.
-- Use the store workspace's own city field while preserving the public result contract.

create or replace function public.zy_featured_stores(p_limit integer default 8)
returns table(id uuid, name text, product_count integer, min_price bigint, city text)
language sql
stable
security definer
set search_path to ''
as $function$
  select
    w.id,
    w.name::text,
    count(p.id)::integer,
    min(coalesce(p.price_yer, 0))::bigint,
    coalesce(w.city, '')::text
  from public.workspaces w
  join public.products p
    on p.store_id = w.id
   and p.is_published
  where w.status = 'active'
    and w.workspace_type = 'store'
  group by w.id, w.name, w.city
  having count(p.id) > 0
  order by count(p.id) desc, w.name
  limit greatest(1, least(coalesce(p_limit, 8), 30));
$function$;

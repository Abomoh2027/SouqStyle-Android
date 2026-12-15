-- 2026-12-15 22:41 UTC: Prevent anonymous callers from entering the internal schema.
-- Preserve the public campaign-click endpoint by running its narrow wrapper
-- with the owner role; reject null/blank/oversized campaign codes first.

create or replace function public.track_campaign_click(p_campaign_code text)
returns boolean
language sql
security definer
set search_path to ''
as $function$
  select case
    when p_campaign_code is null
      or length(btrim(p_campaign_code)) = 0
      or length(p_campaign_code) > 128
      then false
    else private.track_campaign_click(p_campaign_code)
  end;
$function$;

revoke execute on all functions in schema private from anon;
revoke usage on schema private from anon;

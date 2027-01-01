-- Public catalog pages need the English display name and public slug.
-- Keep column-level privileges only; never grant table-wide SELECT.
grant select (name_en, slug)
on table public.stores
to anon;

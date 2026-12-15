-- Preserve historical store attribution on orders, order items and platform commissions.
-- Stores should be closed/suspended rather than physically deleted once they have history.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

alter table public.orders
  drop constraint if exists orders_store_id_fkey;
alter table public.orders
  add constraint orders_store_id_fkey
  foreign key (store_id)
  references public.workspaces(id)
  on delete restrict
  not valid;
alter table public.orders
  validate constraint orders_store_id_fkey;

alter table public.order_items
  drop constraint if exists order_items_store_id_fkey;
alter table public.order_items
  add constraint order_items_store_id_fkey
  foreign key (store_id)
  references public.workspaces(id)
  on delete restrict
  not valid;
alter table public.order_items
  validate constraint order_items_store_id_fkey;

alter table public.platform_commissions
  drop constraint if exists platform_commissions_workspace_id_fkey;
alter table public.platform_commissions
  add constraint platform_commissions_workspace_id_fkey
  foreign key (workspace_id)
  references public.workspaces(id)
  on delete restrict
  not valid;
alter table public.platform_commissions
  validate constraint platform_commissions_workspace_id_fkey;

commit;

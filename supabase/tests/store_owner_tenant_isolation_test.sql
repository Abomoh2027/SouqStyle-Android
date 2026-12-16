-- Read-only tenant isolation check executed as a real store owner.
-- Uses an existing active merchant owner without platform-wide grants.
-- No data is inserted, updated or deleted.
begin;
select set_config(
  'request.jwt.claims',
  (
    select jsonb_build_object(
      'sub', p.id,
      'role', 'authenticated',
      'is_anonymous', false
    )::text
    from public.profiles p
    join public.workspace_members m on m.user_id=p.id
    join public.workspaces w on w.id=m.workspace_id
    where p.role='merchant'
      and p.account_status='active'
      and m.member_role='owner'
      and m.status='active'
      and w.workspace_type='store'
      and w.status='active'
      and not exists (
        select 1 from public.platform_permission_grants g
        where g.user_id=p.id and g.allowed
      )
      and not exists (
        select 1 from private.developer_accounts d
        where d.user_id=p.id
      )
    order by p.created_at,p.id
    limit 1
  ),
  true
);
set local role authenticated;

select jsonb_build_object(
  'test_actor_is_authenticated', auth.uid() is not null,
  'test_actor_is_active_store_owner',
    exists (
      select 1
      from public.workspace_members m
      join public.workspaces w on w.id=m.workspace_id
      where m.user_id=auth.uid()
        and m.member_role='owner'
        and m.status='active'
        and w.workspace_type='store'
        and w.status='active'
    ),
  'workspaces_are_limited_to_owned_or_active_memberships',
    not exists (
      select 1 from public.workspaces w
      where w.owner_user_id<>auth.uid()
        and not exists (
          select 1 from public.workspace_members m
          where m.workspace_id=w.id
            and m.user_id=auth.uid()
            and m.status='active'
        )
    ),
  'orders_are_limited_to_customer_or_authorized_store',
    not exists (
      select 1 from public.orders o
      where o.user_id<>auth.uid()
        and not private.has_workspace_permission(o.store_id,'orders.view')
    ),
  'order_items_require_visible_parent_order',
    not exists (
      select 1 from public.order_items i
      where not exists (
        select 1 from public.orders o
        where o.id=i.order_id
          and (o.user_id=auth.uid() or private.has_workspace_permission(o.store_id,'orders.view'))
      )
    ),
  'payment_proofs_are_limited_to_owner_or_order_staff',
    not exists (
      select 1 from public.payment_proofs p
      where p.user_id<>auth.uid()
        and not private.has_workspace_permission(p.store_id,'orders.view')
    ),
  'order_returns_are_limited_to_owner_or_order_staff',
    not exists (
      select 1 from public.order_returns r
      where r.user_id<>auth.uid()
        and not private.has_workspace_permission(r.store_id,'orders.view')
    ),
  'order_return_items_require_visible_return',
    not exists (
      select 1 from public.order_return_items i
      where not exists (
        select 1 from public.order_returns r
        where r.id=i.return_id
          and (r.user_id=auth.uid() or private.has_workspace_permission(r.store_id,'orders.view'))
      )
    ),
  'inventory_movements_are_limited_to_inventory_view',
    not exists (
      select 1 from public.inventory_movements i
      where not private.has_workspace_permission(i.workspace_id,'inventory.view')
    ),
  'branch_inventory_is_limited_to_inventory_view',
    not exists (
      select 1 from public.store_branch_inventory i
      where not private.has_workspace_permission(i.workspace_id,'inventory.view')
    ),
  'branch_records_are_limited_to_inventory_or_order_permissions',
    not exists (
      select 1 from public.store_branches b
      where not (
        private.has_workspace_permission(b.workspace_id,'inventory.view')
        or private.has_workspace_permission(b.workspace_id,'orders.view')
        or private.has_workspace_permission(b.workspace_id,'orders.manage')
      )
    ),
  'coupons_are_limited_to_offers_view',
    not exists (
      select 1 from public.coupons c
      where not private.has_workspace_permission(c.workspace_id,'offers.view')
    ),
  'campaigns_are_limited_to_offers_view',
    not exists (
      select 1 from public.marketing_campaigns c
      where not private.has_workspace_permission(c.workspace_id,'offers.view')
    ),
  'coupon_redemptions_are_limited_to_customer_or_offers_staff',
    not exists (
      select 1 from public.coupon_redemptions c
      where c.user_id<>auth.uid()
        and not private.has_workspace_permission(c.workspace_id,'offers.view')
    ),
  'platform_fees_are_limited_to_reports_view',
    not exists (
      select 1 from public.platform_fees f
      where not private.has_workspace_permission(f.workspace_id,'reports.view')
    ),
  'settlements_are_limited_to_reports_view',
    not exists (
      select 1 from public.store_settlements s
      where not private.has_workspace_permission(s.workspace_id,'reports.view')
    ),
  'team_members_are_limited_to_self_or_team_managers',
    not exists (
      select 1 from public.workspace_members m
      where m.user_id<>auth.uid()
        and not private.has_workspace_permission(m.workspace_id,'team.manage')
    ),
  'member_overrides_are_limited_to_self_or_team_managers',
    not exists (
      select 1
      from public.workspace_member_permissions o
      join public.workspace_members m on m.id=o.membership_id
      where m.user_id<>auth.uid()
        and not private.has_workspace_permission(m.workspace_id,'team.manage')
    ),
  'addresses_are_owner_only',
    not exists (select 1 from public.addresses a where a.user_id<>auth.uid()),
  'cart_is_owner_only',
    not exists (select 1 from public.cart_items c where c.user_id<>auth.uid()),
  'favorites_are_owner_only',
    not exists (select 1 from public.favorites f where f.user_id<>auth.uid()),
  'notifications_are_owner_only',
    not exists (select 1 from public.notifications n where n.user_id<>auth.uid()),
  'stock_alerts_are_owner_only',
    not exists (select 1 from public.stock_alerts a where a.user_id<>auth.uid()),
  'reviews_only_show_published_or_platform_moderation',
    not exists (
      select 1 from public.reviews r
      where not r.is_published
        and not (private.is_developer()
          or (private.is_platform_admin() and private.has_platform_permission('products.moderate')))
    ),
  'legacy_platform_commissions_have_no_client_select_grant',
    not has_table_privilege('authenticated','public.platform_commissions','SELECT')
) as store_owner_tenant_isolation_test;
rollback;

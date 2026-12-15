-- Generated from live PostgreSQL catalogs for Supabase project cceszlvajepbwfqfzphj.
-- Snapshot date: 2026-12-16
-- Functions 1–100 of 215; sorted by schema, name, and identity arguments.
-- This is a source snapshot, not a complete database restore migration.
-- It requires referenced schemas, types, tables, roles, extensions, and grants to exist first.

-- private.add_workspace_member(p_workspace_id uuid, p_email text, p_member_role text)
CREATE OR REPLACE FUNCTION private.add_workspace_member(p_workspace_id uuid, p_email text, p_member_role text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_target uuid; v_member uuid;
begin
  if v_uid is null or not private.has_workspace_permission(p_workspace_id,'team.manage') then
    raise exception 'team management permission required' using errcode='42501';
  end if;
  if p_member_role not in ('manager','sales_manager','sales_employee','marketing_manager','marketing_employee') then
    raise exception 'unsupported member role';
  end if;
  select u.id into v_target from auth.users u where lower(u.email)=lower(trim(p_email)) limit 1;
  if v_target is null then raise exception 'user must register before invitation'; end if;
  insert into public.workspace_members(workspace_id,user_id,member_role,status,invited_by)
  values(p_workspace_id,v_target,p_member_role,'active',v_uid)
  on conflict(workspace_id,user_id) do update
    set member_role=excluded.member_role,status='active',invited_by=excluded.invited_by
  returning id into v_member;
  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id,details)
  values(v_uid,p_workspace_id,'workspace.member_added','workspace_member',v_member,jsonb_build_object('role',p_member_role));
  return v_member;
end;
$function$


-- private.adjust_workspace_inventory(p_product_id uuid, p_variant_id uuid, p_delta integer, p_note text)
CREATE OR REPLACE FUNCTION private.adjust_workspace_inventory(p_product_id uuid, p_variant_id uuid, p_delta integer, p_note text DEFAULT ''::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_product public.products%rowtype; v_stock integer; v_uid uuid := (select auth.uid());
begin
  if p_delta=0 or abs(p_delta)>10000 then raise exception 'invalid inventory adjustment'; end if;
  select * into v_product from public.products where id=p_product_id for update;
  if not found or v_product.store_id is null or
      not private.has_workspace_permission(v_product.store_id,'inventory.manage') then
    raise exception 'inventory management permission required' using errcode='42501';
  end if;
  if p_variant_id is null then
    v_stock := v_product.stock_quantity + p_delta;
    if v_stock<0 then raise exception 'inventory cannot be negative'; end if;
    update public.products set stock_quantity=v_stock,updated_at=now() where id=p_product_id;
  else
    update public.product_variants set stock_quantity=stock_quantity+p_delta
    where id=p_variant_id and product_id=p_product_id
      and stock_quantity+p_delta>=0
    returning stock_quantity into v_stock;
    if not found then raise exception 'variant unavailable or inventory cannot be negative'; end if;
  end if;
  insert into public.inventory_movements(workspace_id,product_id,variant_id,actor_user_id,quantity_delta,reason,note)
  values(v_product.store_id,p_product_id,p_variant_id,v_uid,p_delta,
    case when p_delta>0 then 'restock' else 'manual_adjustment' end,coalesce(p_note,''));
  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id,details)
  values(v_uid,v_product.store_id,'inventory.adjusted','product',p_product_id,
    jsonb_build_object('variant_id',p_variant_id,'delta',p_delta,'note',coalesce(p_note,'')));
  return v_stock;
end;
$function$


-- private.apply_inventory_movement_to_branch()
CREATE OR REPLACE FUNCTION private.apply_inventory_movement_to_branch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_allocation record;
  v_order_id uuid;
  v_restore_branch_id uuid;
begin
  if new.branch_id is null then
    return new;
  end if;

  if new.reason in ('manual_adjustment', 'restock', 'return_approved') then
    if new.variant_id is null then
      insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
      values(new.workspace_id, new.branch_id, new.product_id, null, new.quantity_delta)
      on conflict (branch_id, product_id) where variant_id is null
      do update
        set quantity = public.store_branch_inventory.quantity + excluded.quantity,
            updated_at = now()
      where public.store_branch_inventory.quantity + excluded.quantity >= 0;
    else
      insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
      values(new.workspace_id, new.branch_id, new.product_id, new.variant_id, new.quantity_delta)
      on conflict (branch_id, product_id, variant_id) where variant_id is not null
      do update
        set quantity = public.store_branch_inventory.quantity + excluded.quantity,
            updated_at = now()
      where public.store_branch_inventory.quantity + excluded.quantity >= 0;
    end if;

    if not found then
      raise exception 'branch inventory cannot become negative';
    end if;
  elsif new.reason = 'order_cancelled' and new.order_id is not null then
    v_order_id := new.order_id;
    for v_allocation in
      select a.*
      from public.order_branch_allocations a
      where a.order_id = v_order_id
        and a.branch_stock_deducted
      for update
    loop
      v_restore_branch_id := v_allocation.branch_id;
      if v_restore_branch_id is null then
        select b.id into v_restore_branch_id
        from public.store_branches b
        where b.workspace_id = v_allocation.workspace_id and b.is_primary;
      end if;
      if v_restore_branch_id is not null then
        if v_allocation.variant_id is null then
          insert into public.store_branch_inventory(
            workspace_id, branch_id, product_id, variant_id, quantity
          )
          values(
            v_allocation.workspace_id, v_restore_branch_id,
            v_allocation.product_id, null, v_allocation.quantity
          )
          on conflict (branch_id, product_id) where variant_id is null
          do update
            set quantity = public.store_branch_inventory.quantity + excluded.quantity,
                updated_at = now();
        else
          insert into public.store_branch_inventory(
            workspace_id, branch_id, product_id, variant_id, quantity
          )
          values(
            v_allocation.workspace_id, v_restore_branch_id,
            v_allocation.product_id, v_allocation.variant_id, v_allocation.quantity
          )
          on conflict (branch_id, product_id, variant_id) where variant_id is not null
          do update
            set quantity = public.store_branch_inventory.quantity + excluded.quantity,
                updated_at = now();
        end if;
      end if;
      update public.order_branch_allocations
      set branch_stock_deducted = false, status = 'released'
      where order_item_id = v_allocation.order_item_id;
    end loop;

    update public.order_branch_allocations
    set status = 'released'
    where order_id = v_order_id and status = 'pending';
  end if;
  return new;
end;
$function$


-- private.assert_no_open_policies()
CREATE OR REPLACE FUNCTION private.assert_no_open_policies()
 RETURNS TABLE(tablename text, policyname text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.tablename::text, p.policyname::text
  from pg_policies p
  where p.schemaname = 'public'
    and (p.qual = 'true' or p.with_check = 'true')
    and p.cmd <> 'SELECT';
$function$


-- private.assert_registered_user()
CREATE OR REPLACE FUNCTION private.assert_registered_user()
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
  if coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) then
    raise exception 'guest accounts cannot perform this action' using errcode = '42501';
  end if;
end;
$function$


-- private.bump_sales_on_delivery()
CREATE OR REPLACE FUNCTION private.bump_sales_on_delivery()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then
    update public.products p
       set sales_count = p.sales_count + s.q
      from (select product_id, sum(quantity)::int as q from public.order_items
            where order_id = new.id and product_id is not null group by product_id) s
     where p.id = s.product_id;
  end if;
  return null;
end;
$function$


-- private.can_manage_product(p_store_id uuid)
CREATE OR REPLACE FUNCTION private.can_manage_product(p_store_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select (private.is_platform_admin() and private.has_platform_permission('products.moderate'))
      or public.zy_owns_store(p_store_id)
      or private.has_workspace_permission(p_store_id, 'products.manage');
$function$


-- private.cancel_my_order(p_order_id uuid)
CREATE OR REPLACE FUNCTION private.cancel_my_order(p_order_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_order public.orders%rowtype;
begin
  perform private.assert_registered_user();
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into v_order from public.orders where id = p_order_id and user_id = v_uid for update;
  if not found then return false; end if;
  if v_order.status <> 'awaiting_confirmation' then
    raise exception 'order can no longer be cancelled';
  end if;
  update public.orders set status = 'cancelled', updated_at = now() where id = p_order_id;
  perform private.restock_order(p_order_id, v_uid);
  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (v_uid, v_order.store_id, 'order.cancelled', 'order', p_order_id,
          jsonb_build_object('from', v_order.status, 'to', 'cancelled', 'by', 'customer'));
  return true;
end;
$function$


-- private.capture_order_branch_allocation()
CREATE OR REPLACE FUNCTION private.capture_order_branch_allocation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_workspace_id uuid;
begin
  select o.store_id into v_workspace_id
  from public.orders o
  where o.id = new.order_id;

  if v_workspace_id is not null and new.product_id is not null then
    insert into public.order_branch_allocations(
      order_item_id, order_id, workspace_id, product_id, variant_id,
      quantity, status, is_legacy, branch_stock_deducted
    )
    values(
      new.id, new.order_id, v_workspace_id, new.product_id, new.variant_id,
      new.quantity, 'pending', false, false
    )
    on conflict (order_item_id) do nothing;
  end if;
  return new;
end;
$function$


-- private.compute_coupon(p_store_id uuid, p_code text, p_user uuid, p_subtotal bigint, p_lock boolean)
CREATE OR REPLACE FUNCTION private.compute_coupon(p_store_id uuid, p_code text, p_user uuid, p_subtotal bigint, p_lock boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  c public.coupons%rowtype;
  v_disc bigint;
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if v_code = '' then
    return jsonb_build_object('valid', false, 'reason', 'empty');
  end if;
  if p_store_id is null then
    return jsonb_build_object('valid', false, 'reason', 'no_store');
  end if;

  -- Prefer a store-specific coupon, then fall back to a platform-wide coupon.
  if p_lock then
    select * into c
    from public.coupons
    where workspace_id = p_store_id and code = v_code
    for update;
    if not found then
      select * into c
      from public.coupons
      where workspace_id is null and code = v_code
      for update;
    end if;
  else
    select * into c
    from public.coupons
    where workspace_id = p_store_id and code = v_code;
    if not found then
      select * into c
      from public.coupons
      where workspace_id is null and code = v_code;
    end if;
  end if;

  if not found then
    return jsonb_build_object('valid', false, 'reason', 'not_found');
  end if;
  if not c.is_active or c.starts_at > now() or (c.ends_at is not null and c.ends_at <= now()) then
    return jsonb_build_object('valid', false, 'reason', 'inactive');
  end if;
  if c.usage_limit is not null and c.used_count >= c.usage_limit then
    return jsonb_build_object('valid', false, 'reason', 'exhausted');
  end if;
  if p_subtotal < coalesce(c.min_subtotal_yer, 0) then
    return jsonb_build_object('valid', false, 'reason', 'min_subtotal', 'min_subtotal_yer', c.min_subtotal_yer);
  end if;
  if exists (
    select 1 from public.coupon_redemptions r
    where r.coupon_id = c.id and r.user_id = p_user
  ) then
    return jsonb_build_object('valid', false, 'reason', 'already_used');
  end if;

  v_disc := round(p_subtotal * c.discount_percent / 100.0)::bigint;
  if c.max_discount_yer is not null then
    v_disc := least(v_disc, c.max_discount_yer);
  end if;
  v_disc := least(greatest(v_disc, 0), greatest(coalesce(p_subtotal, 0), 0));
  return jsonb_build_object(
    'valid', true,
    'coupon_id', c.id,
    'code', c.code,
    'discount_yer', v_disc
  );
end;
$function$


-- private.create_primary_branch_for_workspace()
CREATE OR REPLACE FUNCTION private.create_primary_branch_for_workspace()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if new.workspace_type = 'store'
     and not exists (
       select 1 from public.store_branches b
       where b.workspace_id = new.id and b.is_primary
     ) then
    insert into public.store_branches(workspace_id, name, is_primary)
    values(new.id, 'الفرع الرئيسي', true);
  end if;
  return new;
end;
$function$


-- private.create_store_workspace(p_name text, p_slug text)
CREATE OR REPLACE FUNCTION private.create_store_workspace(p_name text, p_slug text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_role text; v_workspace uuid;
begin
  perform private.assert_registered_user();
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  select p.role into v_role from public.profiles p where p.id=v_uid and p.account_status='active';
  if v_role not in ('merchant','system_admin') and not private.is_developer() then
    raise exception 'merchant role required' using errcode='42501';
  end if;
  insert into public.workspaces(workspace_type,name,slug,owner_user_id,status)
  values ('store',trim(p_name),nullif(lower(trim(p_slug)),''),v_uid,
    case when private.is_platform_admin() then 'active' else 'pending' end)
  returning id into v_workspace;
  insert into public.workspace_members(workspace_id,user_id,member_role,status)
  values(v_workspace,v_uid,'owner',case when private.is_platform_admin() then 'active' else 'pending' end);
  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id)
  values(v_uid,v_workspace,'workspace.created','workspace',v_workspace);
  return v_workspace;
end;
$function$


-- private.effective_price(p_product_id uuid)
CREATE OR REPLACE FUNCTION private.effective_price(p_product_id uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select round(p.price_yer * (100 - coalesce((
           select max(o.discount_percent) from public.offers o
           where o.product_id = p.id and o.is_active and o.starts_at <= now()
             and (o.ends_at is null or o.ends_at > now())), 0)) / 100.0)::bigint
  from public.products p where p.id = p_product_id
$function$


-- private.enforce_row_limit()
CREATE OR REPLACE FUNCTION private.enforce_row_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_col text := tg_argv[0]; v_limit int := tg_argv[1]::int; v_filter text := coalesce(tg_argv[2], 'true'); v_count bigint;
begin
  execute format('select count(*) from %I.%I where %I = $1 and %s', tg_table_schema, tg_table_name, v_col, v_filter)
    into v_count using (to_jsonb(new) ->> v_col)::uuid;
  if v_count >= v_limit then
    raise exception 'limit reached for %', tg_table_name using errcode = '54000';
  end if;
  return new;
end;
$function$


-- private.ensure_workspace_slug()
CREATE OR REPLACE FUNCTION private.ensure_workspace_slug()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.slug is null or btrim(new.slug) = '' then
    new.slug := 'store-' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  return new;
end;
$function$


-- private.guard_order_branch_changes()
CREATE OR REPLACE FUNCTION private.guard_order_branch_changes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if new.fulfillment_branch_id is distinct from old.fulfillment_branch_id
     and new.fulfillment_branch_id is null then
    raise exception 'an assigned fulfillment branch cannot be removed';
  end if;

  if new.fulfillment_branch_id is distinct from old.fulfillment_branch_id
     and new.fulfillment_branch_id is not null then
    if not exists (
      select 1 from public.store_branches b
      where b.id = new.fulfillment_branch_id
        and b.workspace_id = new.store_id
        and b.is_active
    ) then
      raise exception 'branch does not belong to this store or is inactive';
    end if;

    if exists (select 1 from public.order_items oi where oi.order_id = new.id)
       and (
         not exists (
           select 1 from public.order_branch_allocations a
           where a.order_id = new.id
         )
         or exists (
      select 1
      from public.order_branch_allocations a
      where a.order_id = new.id
        and (a.status <> 'assigned' or a.branch_id is distinct from new.fulfillment_branch_id)
         )
       ) then
      raise exception 'order branch allocations must be updated through the branch assignment RPC';
    end if;
  end if;

  if new.store_id is not null
     and new.status = 'shipped'
     and old.status is distinct from 'shipped'
     and new.fulfillment_branch_id is null then
    raise exception 'assign a fulfillment branch before shipping this order';
  end if;
  return new;
end;
$function$


-- private.has_member_permission(p_membership_id uuid, p_permission text)
CREATE OR REPLACE FUNCTION private.has_member_permission(p_membership_id uuid, p_permission text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_member public.workspace_members%rowtype; v_override boolean;
begin
  select m.* into v_member
  from public.workspace_members m
  join public.workspaces w on w.id=m.workspace_id
  where m.id=p_membership_id and m.status='active' and w.status='active';
  if not found then return false; end if;
  if v_member.member_role='owner' then return true; end if;
  select o.allowed into v_override from public.workspace_member_permissions o
  where o.membership_id=v_member.id and o.permission_code=p_permission;
  if found then return v_override; end if;
  return exists(
    select 1 from public.workspace_role_permissions rp
    join public.permission_catalog pc on pc.code=rp.permission_code and pc.is_active
    where rp.member_role=v_member.member_role and rp.permission_code=p_permission
  );
end;
$function$


-- private.has_platform_permission(p_permission text)
CREATE OR REPLACE FUNCTION private.has_platform_permission(p_permission text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_allowed boolean;
begin
  if private.is_developer() then return true; end if;
  if not private.is_platform_admin() then return false; end if;
  select g.allowed into v_allowed
  from public.platform_permission_grants g
  where g.user_id = (select auth.uid()) and g.permission_code = p_permission;
  if found then return v_allowed; end if;
  return false;   -- مدير نظام بلا منح صريح = بلا صلاحية
end;
$function$


-- private.has_workspace_permission(p_workspace_id uuid, p_permission text)
CREATE OR REPLACE FUNCTION private.has_workspace_permission(p_workspace_id uuid, p_permission text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_member public.workspace_members%rowtype; v_override boolean; v_default boolean;
begin
  if private.is_platform_admin() then return true; end if;
  select m.* into v_member
  from public.workspace_members m
  join public.workspaces w on w.id=m.workspace_id
  where m.workspace_id=p_workspace_id and m.user_id=(select auth.uid())
    and m.status='active' and w.status='active';
  if not found then return false; end if;
  if v_member.member_role='owner' then return true; end if;
  select o.allowed into v_override
  from public.workspace_member_permissions o
  where o.membership_id=v_member.id and o.permission_code=p_permission;
  if found then return v_override; end if;
  select exists (
    select 1 from public.workspace_role_permissions rp
    join public.permission_catalog pc on pc.code=rp.permission_code and pc.is_active
    where rp.member_role=v_member.member_role and rp.permission_code=p_permission
  ) into v_default;
  return v_default;
end;
$function$


-- private.is_active_public_store(p_store_id uuid)
CREATE OR REPLACE FUNCTION private.is_active_public_store(p_store_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.workspaces w
    where w.id = p_store_id
      and w.status = 'active'
      and w.workspace_type = 'store'
  );
$function$


-- private.is_developer()
CREATE OR REPLACE FUNCTION private.is_developer()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from private.developer_accounts d
    where d.user_id = (select auth.uid())
  );
$function$


-- private.is_developer_account(p_user_id uuid)
CREATE OR REPLACE FUNCTION private.is_developer_account(p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from private.developer_accounts d where d.user_id = p_user_id);
$function$


-- private.is_platform_admin()
CREATE OR REPLACE FUNCTION private.is_platform_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select private.is_developer() or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('system_admin','admin')
      and p.account_status = 'active'
  );
$function$


-- private.log_order_status()
CREATE OR REPLACE FUNCTION private.log_order_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    insert into public.order_events(order_id, event_type, status, actor_user_id)
    values (new.id, 'status', new.status, new.user_id);
  elsif new.status is distinct from old.status then
    insert into public.order_events(order_id, event_type, status, actor_user_id)
    values (new.id, 'status', new.status, (select auth.uid()));
  end if;
  return null;
end;
$function$


-- private.notify_low_stock()
CREATE OR REPLACE FUNCTION private.notify_low_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.notify_workspace(new.store_id, 'inventory.manage', 'inventory',
    'مخزون منخفض', new.name_ar || ' - المتبقي ' || new.stock_quantity,
    'Low stock', coalesce(new.name_en, new.name_ar) || ' - ' || new.stock_quantity || ' left',
    'product', new.id);
  return null;
end;
$function$


-- private.notify_order_status()
CREATE OR REPLACE FUNCTION private.notify_order_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ar text; v_en text;
begin
  if tg_op = 'INSERT' then
    v_ar := 'تم استلام طلبك'; v_en := 'Order received';
  else
    if new.status = old.status then return null; end if;
    select case new.status when 'confirmed' then 'تم تأكيد طلبك' when 'preparing' then 'جاري تجهيز طلبك'
                           when 'shipped' then 'تم شحن طلبك' when 'delivered' then 'تم تسليم طلبك'
                           when 'cancelled' then 'تم إلغاء طلبك' else 'تحديث على طلبك' end,
           case new.status when 'confirmed' then 'Order confirmed' when 'preparing' then 'Order is being prepared'
                           when 'shipped' then 'Order shipped' when 'delivered' then 'Order delivered'
                           when 'cancelled' then 'Order cancelled' else 'Order update' end
      into v_ar, v_en;
  end if;
  insert into public.notifications(user_id, type, title_ar, body_ar, title_en, body_en, target_type, target_id)
  values (new.user_id, 'order', v_ar, 'رقم الطلب ' || new.order_number, v_en, 'Order ' || new.order_number, 'order', new.id);
  return null;
end;
$function$


-- private.notify_price_drop()
CREATE OR REPLACE FUNCTION private.notify_price_drop()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.notifications(user_id, type, title_ar, body_ar, title_en, body_en, target_type, target_id)
  select f.user_id, 'price_drop', 'انخفض سعر منتج في مفضلتك',
         new.name_ar || ' - الآن ' || new.price_yer || ' ريال',
         'Price drop on your wishlist',
         coalesce(new.name_en, new.name_ar) || ' - now ' || new.price_yer || ' YER',
         'product_public', new.id
  from public.favorites f
  where f.product_id = new.id
  limit 500;
  return null;
end;
$function$


-- private.notify_return_events()
CREATE OR REPLACE FUNCTION private.notify_return_events()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_number text;
begin
  select order_number into v_number from public.orders where id = new.order_id;
  if tg_op = 'INSERT' then
    perform private.notify_workspace(new.store_id, 'orders.manage', 'store_return',
      'طلب إرجاع جديد', 'على الطلب ' || coalesce(v_number, ''),
      'New return request', 'For order ' || coalesce(v_number, ''), 'store_return', new.id);
  else
    if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
      insert into public.notifications(user_id, type, title_ar, body_ar, title_en, body_en, target_type, target_id)
      values (new.user_id, 'return',
        case new.status when 'approved' then 'تمت الموافقة على طلب الإرجاع' else 'تم رفض طلب الإرجاع' end,
        'الطلب ' || coalesce(v_number, ''),
        case new.status when 'approved' then 'Return request approved' else 'Return request rejected' end,
        'Order ' || coalesce(v_number, ''), 'order', new.order_id);
    end if;
    if new.refund_status is distinct from old.refund_status and new.refund_status = 'refunded' then
      insert into public.notifications(user_id, type, title_ar, body_ar, title_en, body_en, target_type, target_id)
      values (new.user_id, 'return', 'تم استرداد مبلغك', 'الطلب ' || coalesce(v_number, ''),
        'Your refund was issued', 'Order ' || coalesce(v_number, ''), 'order', new.order_id);
    end if;
  end if;
  return null;
end;
$function$


-- private.notify_store_new_order()
CREATE OR REPLACE FUNCTION private.notify_store_new_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.store_id is not null then
    perform private.notify_workspace(new.store_id, 'orders.manage', 'store_order',
      'طلب جديد', 'رقم الطلب ' || new.order_number || ' بقيمة ' || new.subtotal_yer - new.discount_yer || ' ريال',
      'New order', 'Order ' || new.order_number || ' worth ' || new.subtotal_yer - new.discount_yer || ' YER',
      'store_order', new.id);
  end if;
  return null;
end;
$function$


-- private.notify_workspace(p_workspace uuid, p_permission text, p_type text, p_title_ar text, p_body_ar text, p_title_en text, p_body_en text, p_target_type text, p_target_id uuid)
CREATE OR REPLACE FUNCTION private.notify_workspace(p_workspace uuid, p_permission text, p_type text, p_title_ar text, p_body_ar text, p_title_en text, p_body_en text, p_target_type text, p_target_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.notifications(user_id, type, title_ar, body_ar, title_en, body_en, target_type, target_id)
  select distinct m.user_id, p_type, p_title_ar, p_body_ar, p_title_en, p_body_en, p_target_type, p_target_id
  from public.workspace_members m
  join public.workspaces w on w.id = m.workspace_id and w.status = 'active'
  where m.workspace_id = p_workspace and m.status = 'active'
    and private.has_member_permission(m.id, p_permission)
$function$


-- private.payment_proof_fill()
CREATE OR REPLACE FUNCTION private.payment_proof_fill()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = new.order_id;
  if not found or v_order.user_id is distinct from (select auth.uid()) then
    raise exception 'الطلب غير موجود' using errcode = '42501';
  end if;
  new.user_id := v_order.user_id;
  new.store_id := v_order.store_id;
  new.status := 'pending';
  new.reviewed_by := null; new.reviewed_at := null; new.review_note := null;
  return new;
end $function$


-- private.place_order(p_address_id uuid, p_payment_method text, p_customer_note text, p_coupon_code text)
CREATE OR REPLACE FUNCTION private.place_order(p_address_id uuid, p_payment_method text DEFAULT 'cash_on_delivery'::text, p_customer_note text DEFAULT ''::text, p_coupon_code text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user_id uuid := (select auth.uid());
  v_order_id uuid := gen_random_uuid();
  v_address jsonb;
  v_subtotal bigint := 0;
  v_net bigint := 0;
  v_quote jsonb;
  v_shipping bigint;
  v_discount bigint := 0;
  v_coupon jsonb;
  v_coupon_id uuid;
  v_coupon_code text;
  v_item record;
  v_available integer;
  v_number text;
  v_cart_count integer := 0;
  v_store_count integer := 0;
  v_store_id uuid;
  v_variant_size text;
  v_variant_color text;
  v_lines jsonb := '[]'::jsonb;
begin
  perform private.assert_registered_user();
  if v_user_id is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if p_payment_method not in ('cash_on_delivery','bank_transfer')
     or not exists (
       select 1 from public.store_settings
       where key='payment_methods' and value ? p_payment_method
     ) then
    raise exception 'unsupported payment method';
  end if;

  select jsonb_build_object(
    'recipient_name',recipient_name,
    'phone',phone,
    'city',city,
    'district',district,
    'address_line',address_line,
    'landmark',landmark
  )
  into v_address
  from public.addresses
  where id = p_address_id and user_id = v_user_id;

  if v_address is null then
    raise exception 'address not found';
  end if;

  -- Serialize checkout attempts for the same user's current cart.
  perform ci.id
  from public.cart_items ci
  where ci.user_id = v_user_id
  order by ci.created_at, ci.id
  for update;
  get diagnostics v_cart_count = row_count;

  if v_cart_count = 0 then
    raise exception 'cart is empty';
  end if;

  -- Do not silently drop unpublished, deleted, or store-less products from the checkout.
  if exists (
    select 1
    from public.cart_items ci
    left join public.products p on p.id = ci.product_id
    where ci.user_id = v_user_id
      and (p.id is null or not p.is_published or p.store_id is null)
  ) then
    raise exception 'cart contains a product that is no longer available';
  end if;

  if exists (
    select 1
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    where ci.user_id = v_user_id
      and (
        ci.quantity < 1 or ci.quantity > 99
        or (
          ci.variant_id is not null
          and not exists (
            select 1 from public.product_variants v
            where v.id = ci.variant_id
              and v.product_id = p.id
              and v.is_active
          )
        )
        or (
          ci.variant_id is null
          and exists (
            select 1 from public.product_variants v
            where v.product_id = p.id and v.is_active
          )
        )
      )
  ) then
    raise exception 'cart contains an invalid quantity or missing product variant';
  end if;

  select count(distinct p.store_id)
  into v_store_count
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.user_id = v_user_id;

  if v_store_count > 1 then
    raise exception 'checkout one store at a time';
  end if;

  select p.store_id
  into v_store_id
  from public.cart_items ci
  join public.products p on p.id = ci.product_id
  where ci.user_id = v_user_id
  limit 1;

  if v_store_id is null or not exists (
    select 1 from public.workspaces w
    where w.id = v_store_id and w.workspace_type = 'store' and w.status = 'active'
  ) then
    raise exception 'store is not active';
  end if;

  -- Lock product rows, then conditionally decrement the exact stock row.
  for v_item in
    select
      ci.product_id,
      ci.variant_id,
      ci.quantity,
      p.name_ar,
      p.images[1] as image_url,
      p.store_id,
      private.effective_price(p.id) as price_yer
    from public.cart_items ci
    join public.products p on p.id = ci.product_id
    where ci.user_id = v_user_id
    order by ci.product_id, ci.variant_id
    for update of ci, p
  loop
    if v_item.price_yer is null or v_item.price_yer <= 0 then
      raise exception 'invalid product price for %', v_item.name_ar;
    end if;

    if v_item.variant_id is null then
      update public.products
      set stock_quantity = stock_quantity - v_item.quantity,
          updated_at = now()
      where id = v_item.product_id
        and store_id = v_store_id
        and is_published
        and stock_quantity >= v_item.quantity
      returning stock_quantity into v_available;

      if not found then
        raise exception 'insufficient stock for %', v_item.name_ar;
      end if;
      v_variant_size := '';
      v_variant_color := '';
    else
      update public.product_variants
      set stock_quantity = stock_quantity - v_item.quantity
      where id = v_item.variant_id
        and product_id = v_item.product_id
        and is_active
        and stock_quantity >= v_item.quantity
      returning size_label, color_label
      into v_variant_size, v_variant_color;

      if not found then
        raise exception 'selected size or color is no longer available for %', v_item.name_ar;
      end if;
    end if;

    v_subtotal := v_subtotal + (v_item.price_yer * v_item.quantity);
    v_lines := v_lines || jsonb_build_array(jsonb_build_object(
      'product_id', v_item.product_id,
      'variant_id', v_item.variant_id,
      'quantity', v_item.quantity,
      'price_yer', v_item.price_yer,
      'product_name_ar', v_item.name_ar,
      'image_url', v_item.image_url,
      'variant_label', concat_ws(' / ', nullif(v_variant_size, ''), nullif(v_variant_color, ''))
    ));
  end loop;

  if v_subtotal <= 0 or jsonb_array_length(v_lines) = 0 then
    raise exception 'cart has no purchasable items';
  end if;

  if p_coupon_code is not null and btrim(p_coupon_code) <> '' then
    v_coupon := private.compute_coupon(v_store_id, p_coupon_code, v_user_id, v_subtotal, true);
    if not coalesce((v_coupon->>'valid')::boolean, false) then
      raise exception 'coupon invalid: %', coalesce(v_coupon->>'reason','unknown');
    end if;
    v_discount := coalesce((v_coupon->>'discount_yer')::bigint, 0);
    v_coupon_id := (v_coupon->>'coupon_id')::uuid;
    v_coupon_code := v_coupon->>'code';
  end if;

  v_net := greatest(v_subtotal - v_discount, 0);
  v_quote := private.shipping_quote(
    v_store_id,
    v_address->>'city',
    v_net,
    v_address->>'district'
  );
  v_shipping := coalesce((v_quote->>'fee_yer')::bigint, 0);
  if v_shipping < 0 then
    raise exception 'invalid shipping quote';
  end if;

  v_number := 'ZY-' || upper(substr(replace(v_order_id::text,'-',''),1,12));
  insert into public.orders(
    id,order_number,user_id,store_id,status,payment_method,currency,
    subtotal_yer,discount_yer,coupon_code,shipping_yer,total_yer,shipping_address,customer_note
  ) values (
    v_order_id,v_number,v_user_id,v_store_id,'awaiting_confirmation',p_payment_method,'YER',
    v_subtotal,v_discount,v_coupon_code,v_shipping,
    v_net + v_shipping,
    v_address,
    left(coalesce(p_customer_note,''),1000)
  );

  if v_coupon_id is not null then
    insert into public.coupon_redemptions(coupon_id,workspace_id,order_id,user_id,discount_yer)
    values (v_coupon_id,v_store_id,v_order_id,v_user_id,v_discount);
    update public.coupons
    set used_count = used_count + 1
    where id = v_coupon_id;
  end if;

  insert into public.order_items(
    order_id,product_id,variant_id,store_id,product_name_ar,image_url,
    variant_label,unit_price_yer,quantity
  )
  select
    v_order_id,
    x.product_id,
    x.variant_id,
    v_store_id,
    x.product_name_ar,
    x.image_url,
    x.variant_label,
    x.price_yer,
    x.quantity
  from jsonb_to_recordset(v_lines) as x(
    product_id uuid,
    variant_id uuid,
    quantity integer,
    price_yer bigint,
    product_name_ar text,
    image_url text,
    variant_label text
  );

  delete from public.cart_items where user_id = v_user_id;
  return v_order_id;
end;
$function$


-- private.prepare_inventory_movement_branch()
CREATE OR REPLACE FUNCTION private.prepare_inventory_movement_branch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_branch_setting text;
  v_workspace_id uuid;
  v_assigned_branch_id uuid;
begin
  if new.branch_id is not null then
    return new;
  end if;

  v_branch_setting := nullif(current_setting('zy.inventory_branch_id', true), '');
  if v_branch_setting is not null then
    new.branch_id := v_branch_setting::uuid;
    return new;
  end if;

  if new.order_id is not null then
    select o.store_id, o.fulfillment_branch_id
      into v_workspace_id, v_assigned_branch_id
    from public.orders o
    where o.id = new.order_id;
    new.branch_id := v_assigned_branch_id;
  else
    select new.workspace_id into v_workspace_id;
  end if;

  if new.branch_id is null and v_workspace_id is not null then
    select b.id into new.branch_id
    from public.store_branches b
    where b.workspace_id = v_workspace_id and b.is_primary;
  end if;
  return new;
end;
$function$


-- private.profile_write_guard()
CREATE OR REPLACE FUNCTION private.profile_write_guard()
 RETURNS TABLE(grantee text, privilege text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.grantee::text, g.privilege_type::text
  from information_schema.column_privileges g
  where g.table_schema = 'public' and g.table_name = 'profiles'
    and g.column_name = 'role' and g.privilege_type in ('INSERT','UPDATE');
$function$


-- private.public_store_catalog()
CREATE OR REPLACE FUNCTION private.public_store_catalog()
 RETURNS TABLE(id uuid, name text, slug text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select w.id,w.name,w.slug from public.workspaces w
  where w.workspace_type='store' and w.status='active' order by w.name;
$function$


-- private.purge_old_data()
CREATE OR REPLACE FUNCTION private.purge_old_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a int; b int; c int; d int; e int := 0; f int;
begin
  delete from public.notifications where is_read and created_at < now() - interval '90 days';  get diagnostics a = row_count;
  delete from public.notifications where created_at < now() - interval '365 days';             get diagnostics b = row_count;
  delete from public.app_sessions where expires_at < now() - interval '7 days';                get diagnostics c = row_count;
  delete from public.cart_items where updated_at < now() - interval '90 days';                 get diagnostics d = row_count;
  delete from public.app_crash_reports where created_at < now() - interval '30 days';          get diagnostics f = row_count;
  begin
    delete from auth.users where is_anonymous and coalesce(last_sign_in_at, created_at) < now() - interval '30 days';
    get diagnostics e = row_count;
  exception when others then
    e := -1;
  end;
  return jsonb_build_object('read_notifications', a, 'old_notifications', b, 'expired_sessions', c,
                            'abandoned_cart_lines', d, 'crash_reports', f, 'stale_guest_accounts', e);
end;
$function$


-- private.record_fee_reversal()
CREATE OR REPLACE FUNCTION private.record_fee_reversal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_fee public.platform_fees%rowtype;
  v_already bigint;
  v_reversal bigint;
begin
  if new.status <> 'approved' or new.store_id is null then
    return new;
  end if;

  -- Use the same per-store transaction lock as settle_platform_fees().
  -- This prevents a settlement from racing an approved-return fee reversal.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.store_id::text, 0)
  );

  select *
    into v_fee
    from public.platform_fees
   where order_id = new.order_id
   for update;

  if not found or v_fee.trial_exempt or v_fee.fee_amount_yer <= 0 then
    return new;
  end if;

  select coalesce(sum(a.fee_reversal_yer), 0)
    into v_already
    from public.platform_fee_adjustments a
   where a.fee_id = v_fee.id;

  v_reversal := least(
    round(new.refund_amount_yer * v_fee.commission_rate)::bigint,
    greatest(v_fee.fee_amount_yer - v_already, 0)
  );

  insert into public.platform_fee_adjustments(
    fee_id, return_id, workspace_id, refund_amount_yer, fee_reversal_yer
  )
  values (
    v_fee.id, new.id, v_fee.workspace_id, new.refund_amount_yer, v_reversal
  )
  on conflict (return_id) do nothing;

  return new;
end;
$function$


-- private.record_platform_commission_on_order()
CREATE OR REPLACE FUNCTION private.record_platform_commission_on_order()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_workspace public.workspaces%rowtype;
  v_start timestamptz;
  v_end timestamptz;
  v_percent numeric;
  v_in_trial boolean := false;
  v_gross bigint;
  v_commission bigint;
begin
  if new.store_id is null then
    return new;
  end if;

  select * into v_workspace
  from public.workspaces
  where id = new.store_id;

  if not found then
    return new;
  end if;

  v_start := coalesce(v_workspace.trial_starts_at, v_workspace.trial_started_at);
  v_end := v_workspace.trial_ends_at;
  v_in_trial := v_start is not null
    and v_end is not null
    and v_end > v_start
    and new.created_at >= v_start
    and new.created_at < v_end;

  v_percent := greatest(coalesce(v_workspace.commission_percent, 1), 0);
  v_gross := greatest(coalesce(new.subtotal_yer, 0) - coalesce(new.discount_yer, 0), 0);
  v_commission := case
    when v_in_trial then 0
    else round(v_gross * v_percent / 100.0)::bigint
  end;

  insert into public.platform_commissions(
    order_id,workspace_id,merchant_user_id,gross_amount_yer,
    commission_percent,commission_amount_yer,during_trial,trial_ends_at,status,notes
  ) values (
    new.id,new.store_id,v_workspace.owner_user_id,v_gross,
    v_percent,v_commission,v_in_trial,v_end,
    case when v_in_trial then 'waived' else 'recorded' end,
    case when v_in_trial then 'فترة تجريبية — بدون عمولة' else 'عمولة منصة '||v_percent||'%' end
  )
  on conflict (order_id) where order_id is not null do nothing;

  return new;
end;
$function$


-- private.reduce_sales_on_return()
CREATE OR REPLACE FUNCTION private.reduce_sales_on_return()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    update public.products p
       set sales_count = greatest(p.sales_count - s.q, 0)
      from (select oi.product_id, sum(ri.quantity)::int as q
            from public.order_return_items ri join public.order_items oi on oi.id = ri.order_item_id
            where ri.return_id = new.id and oi.product_id is not null group by oi.product_id) s
     where p.id = s.product_id;
  end if;
  return null;
end;
$function$


-- private.refresh_product_options(p_product uuid)
CREATE OR REPLACE FUNCTION private.refresh_product_options(p_product uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_sizes text; v_colors text;
begin
  select coalesce(string_agg(s, ',' order by coalesce(array_position(array['XXS','XS','S','M','L','XL','XXL','2XL','XXXL','3XL','4XL'], upper(s)), 100), s), '')
    into v_sizes
  from (select distinct btrim(size_label) as s from public.product_variants
        where product_id = p_product and is_active and nullif(btrim(size_label), '') is not null) x;

  select coalesce(string_agg(c, ',' order by c), '')
    into v_colors
  from (select distinct btrim(color_label) as c from public.product_variants
        where product_id = p_product and is_active and nullif(btrim(color_label), '') is not null) x;

  update public.products
     set sizes = v_sizes, colors = v_colors
   where id = p_product and (sizes is distinct from v_sizes or colors is distinct from v_colors);
end;
$function$


-- private.refresh_product_rating()
CREATE OR REPLACE FUNCTION private.refresh_product_rating()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_product uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p
  set average_rating = coalesce((select round(avg(r.rating)::numeric, 2)
                                 from public.reviews r
                                 where r.product_id = v_product and r.is_published), 0),
      review_count   = (select count(*) from public.reviews r
                        where r.product_id = v_product and r.is_published)
  where p.id = v_product;
  return null;
end;
$function$


-- private.reject_anon_data_mutations()
CREATE OR REPLACE FUNCTION private.reject_anon_data_mutations()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_method text := current_setting('request.method', true);
BEGIN
  IF v_claims ->> 'role' = 'authenticated'
     AND coalesce((v_claims ->> 'is_anonymous')::boolean, false)
     AND v_method IN ('POST', 'PUT', 'PATCH', 'DELETE') THEN
    RAISE EXCEPTION 'Anonymous sessions are read-only; sign in to perform this action.'
      USING ERRCODE = '42501';
  END IF;
END;
$function$


-- private.release_coupon_on_cancel()
CREATE OR REPLACE FUNCTION private.release_coupon_on_cancel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_coupon uuid;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    delete from public.coupon_redemptions where order_id = new.id returning coupon_id into v_coupon;
    if v_coupon is not null then
      update public.coupons set used_count = greatest(used_count - 1, 0) where id = v_coupon;
    end if;
  end if;
  return null;
end;
$function$


-- private.request_workspace_role(p_requested_role text, p_workspace_id uuid, p_full_name text, p_phone text, p_note text)
CREATE OR REPLACE FUNCTION private.request_workspace_role(p_requested_role text, p_workspace_id uuid DEFAULT NULL::uuid, p_full_name text DEFAULT ''::text, p_phone text DEFAULT NULL::text, p_note text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  perform private.assert_registered_user();
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_requested_role not in ('merchant','sales_manager','sales_employee','marketing_manager','marketing_employee') then
    raise exception 'unsupported role request';
  end if;
  if (p_requested_role='merchant' and p_workspace_id is not null)
     or (p_requested_role<>'merchant' and p_workspace_id is null) then
    raise exception 'workspace selection is required for team roles';
  end if;
  if p_workspace_id is not null and not exists (
    select 1 from public.workspaces w where w.id=p_workspace_id and w.workspace_type='store' and w.status='active'
  ) then raise exception 'workspace unavailable'; end if;
  insert into public.account_requests(user_id,requested_role,workspace_id,full_name,phone,note)
  values(v_uid,p_requested_role,p_workspace_id,coalesce(nullif(trim(p_full_name),''),''),nullif(trim(p_phone),''),trim(coalesce(p_note,'')))
  returning id into v_id;
  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id)
  values(v_uid,p_workspace_id,'role.requested','account_request',v_id);
  return v_id;
end;
$function$


-- private.require_variant_for_cart()
CREATE OR REPLACE FUNCTION private.require_variant_for_cart()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.variant_id is null and exists (
       select 1 from public.product_variants v
       where v.product_id = new.product_id and v.is_active) then
    raise exception 'اختر المقاس واللون أولاً' using errcode = '23514';
  end if;
  return new;
end $function$


-- private.restock_on_cancel()
CREATE OR REPLACE FUNCTION private.restock_on_cancel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' and new.store_id is not null then
    perform private.restock_order(new.id, (select auth.uid()));
  end if;
  return new;
end;
$function$


-- private.restock_order(p_order_id uuid, p_actor uuid)
CREATE OR REPLACE FUNCTION private.restock_order(p_order_id uuid, p_actor uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders%rowtype; v_item record;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found then return; end if;
  if exists (
    select 1 from public.inventory_movements m
    where m.order_id = p_order_id and m.reason = 'order_cancelled'
  ) then
    return;
  end if;
  for v_item in
    select product_id, variant_id, quantity
    from public.order_items
    where order_id = p_order_id and product_id is not null
    order by product_id
  loop
    if v_item.variant_id is null then
      update public.products
        set stock_quantity = stock_quantity + v_item.quantity, updated_at = now()
        where id = v_item.product_id;
    else
      update public.product_variants
        set stock_quantity = stock_quantity + v_item.quantity
        where id = v_item.variant_id;
    end if;
    if v_order.store_id is not null then
      insert into public.inventory_movements(workspace_id, product_id, variant_id, actor_user_id,
                                             quantity_delta, reason, note, order_id)
      values (v_order.store_id, v_item.product_id, v_item.variant_id, p_actor,
              v_item.quantity, 'order_cancelled', 'إعادة المخزون بعد إلغاء الطلب', p_order_id);
    end if;
  end loop;
end;
$function$


-- private.review_account_request(p_request_id uuid, p_approve boolean, p_note text)
CREATE OR REPLACE FUNCTION private.review_account_request(p_request_id uuid, p_approve boolean, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_request public.account_requests%rowtype; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into v_request from public.account_requests where id=p_request_id for update;
  if not found or v_request.status<>'pending' then raise exception 'request unavailable'; end if;
  if v_request.workspace_id is null then
    if not private.is_platform_admin() then raise exception 'platform admin required' using errcode='42501'; end if;
  elsif not private.has_workspace_permission(v_request.workspace_id,'team.manage')
      and not private.is_platform_admin() then
    raise exception 'team manager required' using errcode='42501';
  end if;
  if p_approve then
    if v_request.requested_role='merchant' then
      update public.profiles set role='merchant',account_status='active',is_verified=true,updated_at=now()
      where id=v_request.user_id;
    else
      insert into public.workspace_members(workspace_id,user_id,member_role,status,invited_by)
      values(v_request.workspace_id,v_request.user_id,v_request.requested_role,'active',v_uid)
      on conflict(workspace_id,user_id) do update
        set member_role=excluded.member_role,status='active',invited_by=excluded.invited_by;
    end if;
    update public.account_requests set status='approved',reviewed_by=v_uid,reviewed_at=now(),review_note=coalesce(p_note,'')
    where id=p_request_id;
  else
    update public.account_requests set status='rejected',reviewed_by=v_uid,reviewed_at=now(),review_note=coalesce(p_note,'')
    where id=p_request_id;
  end if;
  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id,details)
  values(v_uid,v_request.workspace_id,case when p_approve then 'role_request.approved' else 'role_request.rejected' end,
    'account_request',p_request_id,jsonb_build_object('requested_role',v_request.requested_role));
end;
$function$


-- private.review_workspace(p_workspace_id uuid, p_status text, p_note text)
CREATE OR REPLACE FUNCTION private.review_workspace(p_workspace_id uuid, p_status text, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_owner uuid;
begin
  if not private.is_platform_admin() then raise exception 'platform admin required' using errcode='42501'; end if;
  if p_status not in ('active','suspended','closed') then raise exception 'invalid workspace status'; end if;
  update public.workspaces set status=p_status,updated_at=now() where id=p_workspace_id and workspace_type='store'
  returning owner_user_id into v_owner;
  if not found then raise exception 'workspace not found'; end if;
  update public.workspace_members set status=case when p_status='active' then 'active' when p_status='closed' then 'removed' else 'suspended' end
    where workspace_id=p_workspace_id and member_role='owner';
  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id,details)
  values((select auth.uid()),p_workspace_id,'workspace.status_changed','workspace',p_workspace_id,
    jsonb_build_object('status',p_status,'note',coalesce(p_note,'')));
end;
$function$


-- private.seed_branch_inventory_for_product()
CREATE OR REPLACE FUNCTION private.seed_branch_inventory_for_product()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_branch_id uuid;
begin
  select b.id into v_branch_id
  from public.store_branches b
  where b.workspace_id = new.store_id and b.is_primary and b.is_active;

  if v_branch_id is not null then
    insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
    values(new.store_id, v_branch_id, new.id, null, new.stock_quantity)
    on conflict (branch_id, product_id) where variant_id is null
    do update set quantity = excluded.quantity, updated_at = now();
  end if;
  return new;
end;
$function$


-- private.seed_branch_inventory_for_variant()
CREATE OR REPLACE FUNCTION private.seed_branch_inventory_for_variant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_workspace_id uuid;
  v_branch_id uuid;
begin
  select p.store_id into v_workspace_id
  from public.products p
  where p.id = new.product_id;

  select b.id into v_branch_id
  from public.store_branches b
  where b.workspace_id = v_workspace_id and b.is_primary and b.is_active;

  if v_branch_id is not null then
    delete from public.store_branch_inventory
    where product_id = new.product_id and variant_id is null;

    insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
    values(v_workspace_id, v_branch_id, new.product_id, new.id, new.stock_quantity)
    on conflict (branch_id, product_id, variant_id) where variant_id is not null
    do update set quantity = excluded.quantity, updated_at = now();
  end if;
  return new;
end;
$function$


-- private.set_order_shipping(p_order_id uuid, p_shipping_yer bigint)
CREATE OR REPLACE FUNCTION private.set_order_shipping(p_order_id uuid, p_shipping_yer bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders%rowtype; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_shipping_yer is null or p_shipping_yer < 0 then raise exception 'invalid shipping amount'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then return false; end if;
  if not private.is_platform_admin() and
     (v_order.store_id is null or not private.has_workspace_permission(v_order.store_id,'orders.manage')) then
    raise exception 'order management permission required' using errcode='42501';
  end if;
  if v_order.status not in ('awaiting_confirmation','confirmed','preparing') then
    raise exception 'shipping can no longer be changed';
  end if;
  update public.orders
     set shipping_yer = p_shipping_yer,
         total_yer = subtotal_yer - discount_yer + p_shipping_yer,
         updated_at = now()
   where id = p_order_id;
  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (v_uid, v_order.store_id, 'order.shipping_set', 'order', p_order_id,
          jsonb_build_object('shipping_yer', p_shipping_yer));
  return true;
end;
$function$


-- private.set_order_tracking(p_order_id uuid, p_carrier text, p_tracking_number text)
CREATE OR REPLACE FUNCTION private.set_order_tracking(p_order_id uuid, p_carrier text, p_tracking_number text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders%rowtype; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then return false; end if;
  if not private.is_platform_admin() and
     (v_order.store_id is null or not private.has_workspace_permission(v_order.store_id,'orders.manage')) then
    raise exception 'order management permission required' using errcode='42501';
  end if;
  if v_order.status not in ('confirmed','preparing','shipped') then
    raise exception 'tracking can only be set for confirmed, preparing or shipped orders';
  end if;
  update public.orders
     set carrier = nullif(btrim(p_carrier), ''),
         tracking_number = nullif(btrim(p_tracking_number), ''),
         updated_at = now()
   where id = p_order_id;
  insert into public.order_events(order_id, event_type, note, actor_user_id)
  values (p_order_id, 'tracking',
          concat_ws(' - ', nullif(btrim(p_carrier), ''), nullif(btrim(p_tracking_number), '')), v_uid);
  return true;
end;
$function$


-- private.set_platform_role(p_user_id uuid, p_role text)
CREATE OR REPLACE FUNCTION private.set_platform_role(p_user_id uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_developer() then raise exception 'developer role required' using errcode='42501'; end if;
  if p_role not in ('customer','merchant','system_admin') then raise exception 'unsupported platform role'; end if;
  if exists(select 1 from private.developer_accounts where user_id=p_user_id) then
    raise exception 'developer account cannot be demoted through this function';
  end if;
  update public.profiles set role=p_role,account_status='active',updated_at=now() where id=p_user_id;
  if not found then raise exception 'profile not found'; end if;
  insert into public.audit_log(actor_user_id,action,target_type,target_id,details)
  values((select auth.uid()),'platform.role_changed','profile',p_user_id,jsonb_build_object('role',p_role));
end;
$function$


-- private.set_workspace_member_permission(p_membership_id uuid, p_permission_code text, p_allowed boolean)
CREATE OR REPLACE FUNCTION private.set_workspace_member_permission(p_membership_id uuid, p_permission_code text, p_allowed boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_membership public.workspace_members%rowtype; v_delegable boolean; v_uid uuid := (select auth.uid());
begin
  select * into v_membership from public.workspace_members where id=p_membership_id and status='active';
  if not found or not private.has_workspace_permission(v_membership.workspace_id,'team.manage') then
    raise exception 'team management permission required' using errcode='42501';
  end if;
  select delegable into v_delegable from public.permission_catalog where code=p_permission_code and is_active;
  if not found or not v_delegable or v_membership.member_role='owner' then
    raise exception 'permission cannot be delegated';
  end if;
  insert into public.workspace_member_permissions(membership_id,permission_code,allowed,granted_by)
  values(p_membership_id,p_permission_code,p_allowed,v_uid)
  on conflict(membership_id,permission_code) do update
    set allowed=excluded.allowed,granted_by=excluded.granted_by,updated_at=now();
  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id,details)
  values(v_uid,v_membership.workspace_id,'workspace.permission_changed','workspace_member',p_membership_id,
    jsonb_build_object('permission',p_permission_code,'allowed',p_allowed));
end;
$function$


-- private.shipping_fee(p_store_id uuid, p_city text)
CREATE OR REPLACE FUNCTION private.shipping_fee(p_store_id uuid, p_city text)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (private.shipping_quote(p_store_id, p_city, 0, '') ->> 'fee_yer')::bigint;
$function$


-- private.shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint)
CREATE OR REPLACE FUNCTION private.shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (private.shipping_quote(p_store_id, p_city, p_subtotal, '') ->> 'fee_yer')::bigint;
$function$


-- private.shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint, p_district text)
CREATE OR REPLACE FUNCTION private.shipping_quote(p_store_id uuid, p_city text, p_subtotal bigint, p_district text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_fee bigint;
  v_days_min smallint;
  v_days_max smallint;
  v_default bigint;
  v_threshold bigint;
  v_city text := coalesce(btrim(p_city), '');
  v_district text := coalesce(btrim(p_district), '');
begin
  if p_store_id is null then
    return jsonb_build_object('fee_yer', null, 'days_min', null, 'days_max', null, 'free_threshold_yer', null);
  end if;

  -- 1) تطابق تام: مدينة + مديرية
  if v_district <> '' then
    select z.fee_yer, z.days_min, z.days_max into v_fee, v_days_min, v_days_max
    from public.shipping_zones z
    where z.workspace_id = p_store_id and z.is_active
      and lower(btrim(z.city)) = lower(v_city)
      and lower(btrim(z.district)) = lower(v_district)
    limit 1;
  end if;

  -- 2) مدينة فقط (صف عام للمدينة)
  if v_fee is null then
    select z.fee_yer, z.days_min, z.days_max into v_fee, v_days_min, v_days_max
    from public.shipping_zones z
    where z.workspace_id = p_store_id and z.is_active
      and lower(btrim(z.city)) = lower(v_city)
      and btrim(z.district) = ''
    limit 1;
  end if;

  -- 3) أي صف للمدينة (توافق خلفي)
  if v_fee is null then
    select z.fee_yer, z.days_min, z.days_max into v_fee, v_days_min, v_days_max
    from public.shipping_zones z
    where z.workspace_id = p_store_id and z.is_active
      and lower(btrim(z.city)) = lower(v_city)
    order by (btrim(z.district) = '') desc
    limit 1;
  end if;

  -- 4) السعر الافتراضي للمتجر
  if v_fee is null then
    select (s.value #>> '{}')::bigint into v_default
    from public.store_settings s where s.key = 'shipping_fee_yer' limit 1;
    v_fee := coalesce(v_default, 0);
  end if;

  select (s.value #>> '{}')::bigint into v_threshold
  from public.store_settings s where s.key = 'free_shipping_threshold_yer' limit 1;

  if v_threshold is not null and coalesce(p_subtotal, 0) >= v_threshold then
    return jsonb_build_object(
      'fee_yer', 0,
      'days_min', v_days_min,
      'days_max', v_days_max,
      'free_threshold_yer', v_threshold,
      'free', true
    );
  end if;

  return jsonb_build_object(
    'fee_yer', v_fee,
    'days_min', v_days_min,
    'days_max', v_days_max,
    'free_threshold_yer', v_threshold,
    'free', false
  );
end;
$function$


-- private.single_default_address()
CREATE OR REPLACE FUNCTION private.single_default_address()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.is_default then
    update public.addresses set is_default = false
     where user_id = new.user_id and is_default and id <> new.id;
  end if;
  return new;
end;
$function$


-- private.stock_alert_on_product()
CREATE OR REPLACE FUNCTION private.stock_alert_on_product()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if old.stock_quantity <= 0 and new.stock_quantity > 0 then
    update public.stock_alerts set triggered_at = now()
     where product_id = new.id and variant_id is null and triggered_at is null;
  end if;
  return null;
end $function$


-- private.stock_alert_on_variant()
CREATE OR REPLACE FUNCTION private.stock_alert_on_variant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if old.stock_quantity <= 0 and new.stock_quantity > 0 then
    update public.stock_alerts set triggered_at = now()
     where variant_id = new.id and triggered_at is null;
  end if;
  return null;
end $function$


-- private.store_sales_report(p_workspace_id uuid, p_days integer)
CREATE OR REPLACE FUNCTION private.store_sales_report(p_workspace_id uuid, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_days integer := least(greatest(coalesce(p_days, 30), 1), 365); v_from timestamptz; v_result jsonb;
begin
  if not private.is_platform_admin() and not private.has_workspace_permission(p_workspace_id, 'reports.view') then
    raise exception 'reports permission required' using errcode='42501';
  end if;
  v_from := now() - make_interval(days => v_days);
  select jsonb_build_object(
    'days', v_days,
    'orders_by_status', coalesce((select jsonb_object_agg(s.status, s.c) from (
        select status, count(*) c from public.orders
        where store_id = p_workspace_id and created_at >= v_from group by status) s), '{}'::jsonb),
    'revenue_yer', coalesce((select sum(coalesce(total_yer, subtotal_yer - discount_yer)) from public.orders
        where store_id = p_workspace_id and created_at >= v_from and status = 'delivered'), 0),
    'discounts_yer', coalesce((select sum(discount_yer) from public.orders
        where store_id = p_workspace_id and created_at >= v_from and status <> 'cancelled'), 0),
    'top_products', coalesce((select jsonb_agg(t) from (
        select oi.product_name_ar as name, sum(oi.quantity)::int as units, sum(oi.line_total_yer) as sales_yer
        from public.order_items oi join public.orders o on o.id = oi.order_id
        where o.store_id = p_workspace_id and o.created_at >= v_from and o.status <> 'cancelled'
        group by oi.product_name_ar order by units desc limit 5) t), '[]'::jsonb),
    'daily', coalesce((select jsonb_agg(d order by d.day) from (
        select date_trunc('day', created_at)::date as day, count(*) as orders,
               sum(coalesce(total_yer, subtotal_yer - discount_yer)) filter (where status <> 'cancelled') as sales_yer
        from public.orders where store_id = p_workspace_id and created_at >= v_from group by 1) d), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$


-- private.sync_product_stock_from_variants()
CREATE OR REPLACE FUNCTION private.sync_product_stock_from_variants()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_product uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p
     set stock_quantity = coalesce((select sum(v.stock_quantity)::int
                                    from public.product_variants v
                                    where v.product_id = v_product and v.is_active), 0)
   where p.id = v_product
     and exists (select 1 from public.product_variants v where v.product_id = v_product);
  return null;
end;
$function$


-- private.sync_profile_from_auth()
CREATE OR REPLACE FUNCTION private.sync_profile_from_auth()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_email text := lower(coalesce(new.email,''));
  v_account_type text := coalesce(new.raw_user_meta_data->>'account_type','individual');
begin
  if v_account_type not in ('individual','company','shop','merchant','sales_manager','sales_employee','marketing_manager','marketing_employee') then
    v_account_type := 'individual';
  end if;
  insert into public.profiles(id,email,display_name,role,account_status,account_type)
  values(new.id,nullif(v_email,''),coalesce(new.raw_user_meta_data->>'full_name',''),'customer','active',v_account_type)
  on conflict (id) do update set email=excluded.email;
  if tg_op = 'INSERT' then
    insert into public.audit_log(actor_user_id,action,target_type,target_id,details)
    values(new.id,'account.created','auth_user',new.id,jsonb_build_object('source','auth.users trigger'));
  end if;
  if v_email<>'' and exists(select 1 from private.developer_allowlist d where d.email=v_email) then
    insert into private.developer_accounts(user_id) values(new.id) on conflict do nothing;
  end if;
  return new;
end;
$function$


-- private.touch_updated_at()
CREATE OR REPLACE FUNCTION private.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ begin new.updated_at := now(); return new; end; $function$


-- private.track_campaign_click(p_campaign_code text)
CREATE OR REPLACE FUNCTION private.track_campaign_click(p_campaign_code text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.marketing_campaigns
    set click_count=click_count+1
  where campaign_code=upper(trim(p_campaign_code))
    and status='active' and starts_at<=now() and (ends_at is null or ends_at>now());
  return found;
end;
$function$


-- private.update_workspace_order_status(p_order_id uuid, p_new_status text)
CREATE OR REPLACE FUNCTION private.update_workspace_order_status(p_order_id uuid, p_new_status text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders%rowtype; v_uid uuid := (select auth.uid()); v_valid boolean;
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then return false; end if;
  if not private.is_platform_admin() and
     (v_order.store_id is null or not private.has_workspace_permission(v_order.store_id,'orders.manage')) then
    raise exception 'order management permission required' using errcode='42501';
  end if;
  v_valid := case v_order.status
    when 'awaiting_confirmation' then p_new_status in ('confirmed','cancelled')
    when 'confirmed' then p_new_status in ('preparing','cancelled')
    when 'preparing' then p_new_status in ('shipped','cancelled')
    when 'shipped' then p_new_status = 'delivered'
    else false end;
  if not v_valid then raise exception 'invalid order status transition'; end if;
  update public.orders set status = p_new_status, updated_at = now() where id = p_order_id;
  if p_new_status = 'cancelled' then
    perform private.restock_order(p_order_id, v_uid);
  end if;
  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (v_uid, v_order.store_id, 'order.status_changed', 'order', p_order_id,
          jsonb_build_object('from', v_order.status, 'to', p_new_status));
  return true;
end;
$function$


-- private.variants_refresh_options()
CREATE OR REPLACE FUNCTION private.variants_refresh_options()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.refresh_product_options(coalesce(new.product_id, old.product_id));
  return null;
end;
$function$


-- private.void_commission_on_cancel()
CREATE OR REPLACE FUNCTION private.void_commission_on_cancel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_row public.platform_commissions%rowtype;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    for v_row in
      select * from public.platform_commissions
      where order_id = new.id and status in ('recorded', 'waived')
    loop
      update public.platform_commissions
      set status = 'cancelled',
          commission_amount_yer = 0,
          notes = concat_ws(' | ', nullif(v_row.notes, ''),
                  'ملغاة بإلغاء الطلب — العمولة الأصلية ' || v_row.commission_amount_yer || ' ر.ي')
      where id = v_row.id;
      insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
      values ((select auth.uid()), v_row.workspace_id, 'commission.voided_on_cancel', 'platform_commission', v_row.id,
              jsonb_build_object('order_id', new.id, 'previous_amount_yer', v_row.commission_amount_yer, 'previous_status', v_row.status));
    end loop;
  end if;
  return new;
end;
$function$


-- private.workspace_summary(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION private.workspace_summary(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_result jsonb;
begin
  if not private.is_platform_admin() and not private.has_workspace_permission(p_workspace_id,'reports.view') then
    raise exception 'reports permission required' using errcode='42501';
  end if;
  select jsonb_build_object(
    'orders_total',count(o.id),
    'orders_pending',count(o.id) filter(where o.status='awaiting_confirmation'),
    'revenue_yer',coalesce(sum(o.total_yer) filter(where o.status<>'cancelled'),0),
    'products_total',(select count(*) from public.products p where p.store_id=p_workspace_id),
    'products_low_stock',(select count(*) from public.products p where p.store_id=p_workspace_id and p.stock_quantity<=5)
  ) into v_result
  from public.orders o where o.store_id=p_workspace_id;
  return coalesce(v_result,'{}'::jsonb);
end;
$function$


-- private.workspace_team(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION private.workspace_team(p_workspace_id uuid)
 RETURNS TABLE(membership_id uuid, user_id uuid, display_name text, email text, member_role text, status text, effective_permissions text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_platform_admin() and not private.has_workspace_permission(p_workspace_id,'team.manage') then
    raise exception 'team management permission required' using errcode='42501';
  end if;
  return query
    select m.id,m.user_id,p.display_name,p.email,m.member_role,m.status,
      coalesce((
        select array_agg(pc.code order by pc.code)
        from public.permission_catalog pc
        where pc.is_active and private.has_member_permission(m.id,pc.code)
      ),array[]::text[])
    from public.workspace_members m
    join public.profiles p on p.id=m.user_id
    where m.workspace_id=p_workspace_id
    order by m.created_at;
end;
$function$


-- private.write_change_audit()
CREATE OR REPLACE FUNCTION private.write_change_audit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_old jsonb;
  v_new jsonb;
  v_diff jsonb := '{}'::jsonb;
  v_key text;
  v_row_id uuid;
  v_uid uuid := (select auth.uid());
  v_workspace uuid;
begin
  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);

    for v_key in select jsonb_object_keys(v_new) loop
      if v_key = 'updated_at' then continue; end if;
      if coalesce(v_old->v_key, 'null'::jsonb) is distinct from coalesce(v_new->v_key, 'null'::jsonb) then
        v_diff := v_diff || jsonb_build_object(
          v_key, jsonb_build_object('old', v_old->v_key, 'new', v_new->v_key)
        );
      end if;
    end loop;

    if v_diff = '{}'::jsonb then
      return null;
    end if;
  end if;

  begin
    if tg_table_name = 'workspace_member_permissions' then
      v_row_id := coalesce((v_new->>'membership_id')::uuid, (v_old->>'membership_id')::uuid);
      select m.workspace_id into v_workspace
      from public.workspace_members m where m.id = v_row_id;
    else
      v_row_id := coalesce((v_new->>'id')::uuid, (v_old->>'id')::uuid);
      v_workspace := coalesce((v_new->>'store_id')::uuid, (v_new->>'workspace_id')::uuid,
                              (v_old->>'store_id')::uuid, (v_old->>'workspace_id')::uuid);
    end if;
  exception when others then
    v_row_id := null;
    v_workspace := null;
  end;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (
    v_uid,
    v_workspace,
    tg_table_name || case when tg_op = 'DELETE' then '.deleted' else '.updated' end,
    tg_table_name,
    v_row_id,
    case when tg_op = 'DELETE' then jsonb_build_object('deleted_row', v_old) else v_diff end
  );

  return null;
end;
$function$


-- public.add_workspace_member(p_workspace_id uuid, p_email text, p_member_role text)
CREATE OR REPLACE FUNCTION public.add_workspace_member(p_workspace_id uuid, p_email text, p_member_role text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.add_workspace_member(p_workspace_id,p_email,p_member_role) $function$


-- public.adjust_store_branch_inventory(p_branch_id uuid, p_product_id uuid, p_variant_id uuid, p_delta integer, p_note text)
CREATE OR REPLACE FUNCTION public.adjust_store_branch_inventory(p_branch_id uuid, p_product_id uuid, p_variant_id uuid, p_delta integer, p_note text DEFAULT ''::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_workspace_id uuid;
  v_product_workspace_id uuid;
  v_stock integer;
begin
  select b.workspace_id into v_workspace_id
  from public.store_branches b
  where b.id = p_branch_id and b.is_active;
  select p.store_id into v_product_workspace_id
  from public.products p
  where p.id = p_product_id;
  if v_workspace_id is null or v_workspace_id is distinct from v_product_workspace_id then
    raise exception 'product and branch must belong to the same store';
  end if;
  if not private.has_workspace_permission(v_workspace_id, 'inventory.manage') then
    raise exception 'inventory management permission required' using errcode = '42501';
  end if;

  perform set_config('zy.inventory_branch_id', p_branch_id::text, true);
  select private.adjust_workspace_inventory(
    p_product_id => p_product_id,
    p_variant_id => p_variant_id,
    p_delta => p_delta,
    p_note => coalesce(p_note, '')
  ) into v_stock;
  return v_stock;
end;
$function$


-- public.adjust_workspace_inventory(p_product_id uuid, p_variant_id uuid, p_delta integer, p_note text)
CREATE OR REPLACE FUNCTION public.adjust_workspace_inventory(p_product_id uuid, p_variant_id uuid, p_delta integer, p_note text DEFAULT ''::text)
 RETURNS integer
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.adjust_workspace_inventory(p_product_id,p_variant_id,p_delta,p_note) $function$


-- public.anaqa_record_platform_fee()
CREATE OR REPLACE FUNCTION public.anaqa_record_platform_fee()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  w record;
  p record;
  sale bigint;
  exempt boolean;
begin
  if new.status <> 'delivered' or new.store_id is null then
    return new;
  end if;

  select coalesce(trial_started_at, trial_starts_at) as trial_start,
         trial_ends_at as trial_end
    into w
  from public.workspaces
  where id = new.store_id;

  select commission_rate into p
  from public.platform_policy
  where id = true;

  sale := greatest(0, coalesce(new.subtotal_yer, 0) - coalesce(new.discount_yer, 0));
  exempt := w.trial_start is not null
        and w.trial_end is not null
        and new.created_at >= w.trial_start
        and new.created_at < w.trial_end;

  insert into public.platform_fees(
    order_id, workspace_id, sale_amount_yer, commission_rate, fee_amount_yer, trial_exempt
  )
  values (
    new.id,
    new.store_id,
    sale,
    case when exempt then 0 else coalesce(p.commission_rate, 0.01) end,
    case when exempt then 0 else round(sale * coalesce(p.commission_rate, 0.01))::bigint end,
    exempt
  )
  on conflict(order_id) do nothing;

  return new;
end;
$function$


-- public.anaqa_workspace_trial()
CREATE OR REPLACE FUNCTION public.anaqa_workspace_trial()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_trial_days integer := 30;
  v_start timestamptz;
begin
  if new.workspace_type = 'store' and new.status = 'active' then
    select coalesce(nullif((value #>> '{}')::integer, 0), 30)
      into v_trial_days
    from public.store_settings
    where key = 'trial_days'
    limit 1;

    v_start := coalesce(new.trial_started_at, new.trial_starts_at, new.approved_at, now());
    new.approved_at := coalesce(new.approved_at, v_start);
    new.trial_started_at := coalesce(new.trial_started_at, v_start);
    new.trial_starts_at := coalesce(new.trial_starts_at, v_start);

    if new.trial_ends_at is null then
      new.trial_ends_at := v_start + make_interval(days => v_trial_days);
    end if;
  end if;
  return new;
end;
$function$


-- public.assign_order_branch(p_order_id uuid, p_branch_id uuid)
CREATE OR REPLACE FUNCTION public.assign_order_branch(p_order_id uuid, p_branch_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_order public.orders%rowtype;
  v_workspace_id uuid;
  v_item record;
  v_branch_quantity integer;
  v_total_quantity bigint;
  v_other_pending bigint;
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.store_id is null then
    raise exception 'store order not found';
  end if;
  v_workspace_id := v_order.store_id;
  if not private.is_platform_admin()
     and not private.has_workspace_permission(v_workspace_id, 'orders.manage') then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  if v_order.status not in ('awaiting_confirmation', 'confirmed', 'preparing') then
    raise exception 'branch can only be assigned before shipping';
  end if;
  if not exists (
    select 1 from public.store_branches b
    where b.id = p_branch_id and b.workspace_id = v_workspace_id and b.is_active
  ) then
    raise exception 'active branch not found for this store';
  end if;
  if v_order.fulfillment_branch_id = p_branch_id then
    return true;
  end if;
  if v_order.fulfillment_branch_id is not null
     and v_order.fulfillment_branch_id <> p_branch_id then
    raise exception 'order already has a fulfillment branch';
  end if;
  if not exists (
    select 1 from public.order_branch_allocations a
    where a.order_id = p_order_id and a.status = 'pending'
  ) then
    raise exception 'order has no pending inventory allocation';
  end if;

  for v_item in
    select a.product_id, a.variant_id, sum(a.quantity)::integer as quantity,
           bool_or(a.is_legacy) as is_legacy
    from public.order_branch_allocations a
    where a.order_id = p_order_id and a.status = 'pending'
    group by a.product_id, a.variant_id
    order by a.product_id, a.variant_id
  loop
    if not v_item.is_legacy then
      if v_item.variant_id is null then
        select i.quantity into v_branch_quantity
        from public.store_branch_inventory i
        where i.branch_id = p_branch_id and i.product_id = v_item.product_id and i.variant_id is null
        for update;
      else
        select i.quantity into v_branch_quantity
        from public.store_branch_inventory i
        where i.branch_id = p_branch_id and i.product_id = v_item.product_id and i.variant_id = v_item.variant_id
        for update;
      end if;
      if coalesce(v_branch_quantity, 0) < v_item.quantity then
        raise exception 'insufficient stock in the selected branch for product %', v_item.product_id;
      end if;

      select coalesce(sum(i.quantity), 0) into v_total_quantity
      from public.store_branch_inventory i
      where i.workspace_id = v_workspace_id
        and i.product_id = v_item.product_id
        and i.variant_id is not distinct from v_item.variant_id;
      select coalesce(sum(a.quantity), 0) into v_other_pending
      from public.order_branch_allocations a
      where a.workspace_id = v_workspace_id
        and a.product_id = v_item.product_id
        and a.variant_id is not distinct from v_item.variant_id
        and a.status = 'pending'
        and not a.is_legacy
        and a.order_id <> p_order_id;
      if v_total_quantity - v_item.quantity < v_other_pending then
        raise exception 'inventory is reserved for other pending orders';
      end if;

      update public.store_branch_inventory
      set quantity = quantity - v_item.quantity, updated_at = now()
      where branch_id = p_branch_id
        and product_id = v_item.product_id
        and variant_id is not distinct from v_item.variant_id
        and quantity >= v_item.quantity;
      if not found then
        raise exception 'insufficient stock in the selected branch';
      end if;

      insert into public.inventory_movements(
        workspace_id, branch_id, product_id, variant_id, actor_user_id,
        quantity_delta, reason, note, order_id
      ) values (
        v_workspace_id, p_branch_id, v_item.product_id, v_item.variant_id,
        v_uid, -v_item.quantity, 'order_branch_assigned',
        'تم تخصيص مخزون الطلب للفرع', p_order_id
      );
    end if;

    update public.order_branch_allocations
    set branch_id = p_branch_id,
        status = 'assigned',
        branch_stock_deducted = true,
        assigned_at = now(),
        assigned_by = v_uid
    where order_id = p_order_id
      and product_id = v_item.product_id
      and variant_id is not distinct from v_item.variant_id
      and status = 'pending';
  end loop;

  update public.orders
  set fulfillment_branch_id = p_branch_id, updated_at = now()
  where id = p_order_id;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values(v_uid, v_workspace_id, 'order.branch_assigned', 'order', p_order_id,
         jsonb_build_object('branch_id', p_branch_id));
  return true;
end;
$function$


-- public.cancel_my_order(p_order_id uuid)
CREATE OR REPLACE FUNCTION public.cancel_my_order(p_order_id uuid)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.cancel_my_order(p_order_id) $function$


-- public.create_store_branch(p_workspace_id uuid, p_name text, p_address text, p_city text, p_phone text)
CREATE OR REPLACE FUNCTION public.create_store_branch(p_workspace_id uuid, p_name text, p_address text DEFAULT ''::text, p_city text DEFAULT ''::text, p_phone text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_branch_id uuid;
begin
  if v_uid is null or not private.has_workspace_permission(p_workspace_id, 'inventory.manage') then
    raise exception 'inventory management permission required' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_name, ''))) = 0 or length(p_name) > 120 then
    raise exception 'branch name is required and must be at most 120 characters';
  end if;
  if not exists (
    select 1 from public.workspaces w
    where w.id = p_workspace_id and w.workspace_type = 'store'
  ) then
    raise exception 'store workspace not found';
  end if;

  insert into public.store_branches(workspace_id, name, address, city, phone, created_by)
  values(p_workspace_id, btrim(p_name), coalesce(p_address, ''), coalesce(p_city, ''), coalesce(p_phone, ''), v_uid)
  returning id into v_branch_id;
  return v_branch_id;
end;
$function$


-- public.create_store_workspace(p_name text, p_slug text)
CREATE OR REPLACE FUNCTION public.create_store_workspace(p_name text, p_slug text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.create_store_workspace(p_name,p_slug) $function$


-- public.delete_my_account(p_confirm text)
CREATE OR REPLACE FUNCTION public.delete_my_account(p_confirm text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'authentication required' using errcode = '42501'; end if;
  if p_confirm is distinct from 'DELETE' then raise exception 'confirmation required'; end if;
  if private.is_platform_admin() then raise exception 'platform admin accounts cannot be deleted from the app'; end if;
  if exists (select 1 from public.workspaces where owner_user_id = v and status <> 'closed') then
    raise exception 'close or transfer your store before deleting the account';
  end if;
  if exists (select 1 from public.orders where user_id = v and status not in ('delivered', 'cancelled')) then
    raise exception 'you have open orders';
  end if;
  if exists (select 1 from public.order_returns where user_id = v and (status = 'requested' or (status = 'approved' and refund_status = 'pending'))) then
    raise exception 'you have open returns';
  end if;

  -- The audit row must not reference the user who is about to disappear
  insert into public.audit_log(actor_user_id, action, target_type, target_id, details)
  values (null, 'account.deleted', 'user', v, jsonb_build_object('user_id', v));

  -- Audit triggers on profiles record auth.uid() as the actor; clear the session identity so
  -- cascading deletes do not point at a user row that is being removed.
  perform set_config('request.jwt.claims', '{}', true);
  perform set_config('request.jwt.claim.sub', '', true);

  begin
    delete from auth.users where id = v;
    return 'deleted';
  exception when foreign_key_violation then
    delete from public.addresses where user_id = v;
    delete from public.favorites where user_id = v;
    delete from public.cart_items where user_id = v;
    delete from public.notifications where user_id = v;
    delete from public.support_tickets where user_id = v;
    delete from public.workspace_members where user_id = v;
    update public.reviews set review_text = '' where user_id = v;
    delete from auth.identities where user_id = v;
    delete from auth.sessions where user_id = v;
    update auth.users
       set email = 'deleted-' || v::text || '@deleted.invalid', phone = null, encrypted_password = null,
           raw_user_meta_data = '{}'::jsonb, banned_until = 'infinity'
     where id = v;
    update public.profiles
       set display_name = 'مستخدم محذوف', phone = null, email = 'deleted-' || v::text || '@deleted.invalid',
           account_status = 'deleted'
     where id = v;
    return 'anonymized';
  end;
end;
$function$


-- public.delete_product_permanently(p_product_id uuid)
CREATE OR REPLACE FUNCTION public.delete_product_permanently(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_prod public.products%rowtype;
begin
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'غير مسموح';
  end if;

  select * into v_prod from public.products where id = p_product_id;
  if not found then raise exception 'المنتج غير موجود'; end if;

  if not (private.is_platform_admin()
          or private.has_workspace_permission(v_prod.store_id, 'products.manage')) then
    raise exception 'لا تملك صلاحية حذف هذا المنتج';
  end if;

  if exists (select 1 from public.inventory_movements       where product_id = p_product_id)
  or exists (select 1 from public.order_branch_allocations  where product_id = p_product_id)
  or exists (select 1 from public.order_items               where product_id = p_product_id) then
    raise exception 'لا يمكن الحذف النهائي: للمنتج حركات مخزون أو طلبات. استخدم الأرشفة بدلاً منه';
  end if;

  delete from public.products where id = p_product_id;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (auth.uid(), v_prod.store_id, 'product.deleted', 'product', p_product_id,
          jsonb_build_object('name', v_prod.name_ar, 'slug', v_prod.slug));

  return jsonb_build_object('deleted', true, 'images', to_jsonb(v_prod.images));
end $function$


-- public.export_my_data()
CREATE OR REPLACE FUNCTION public.export_my_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'authentication required' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) - 'password_hash' from public.profiles p where p.id = v),
    'addresses', coalesce((select jsonb_agg(to_jsonb(a)) from public.addresses a where a.user_id = v), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(to_jsonb(o) || jsonb_build_object('items',
                 (select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) from public.order_items i where i.order_id = o.id)))
               from public.orders o where o.user_id = v), '[]'::jsonb),
    'returns', coalesce((select jsonb_agg(to_jsonb(r)) from public.order_returns r where r.user_id = v), '[]'::jsonb),
    'favorites', coalesce((select jsonb_agg(f.product_id) from public.favorites f where f.user_id = v), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(rv)) from public.reviews rv where rv.user_id = v), '[]'::jsonb),
    'support_tickets', coalesce((select jsonb_agg(to_jsonb(t)) from public.support_tickets t where t.user_id = v), '[]'::jsonb)
  );
end;
$function$


-- public.fn_categories_before_write()
CREATE OR REPLACE FUNCTION public.fn_categories_before_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_parent_depth SMALLINT;
    v_cycle        BOOLEAN;
BEGIN
    IF NEW.parent_id IS NULL THEN
        NEW.depth := 0;
        RETURN NEW;
    END IF;

    WITH RECURSIVE ancestors AS (
        SELECT id, parent_id, 1 AS lvl FROM categories WHERE id = NEW.parent_id
        UNION ALL
        SELECT c.id, c.parent_id, a.lvl + 1
          FROM categories c JOIN ancestors a ON c.id = a.parent_id
         WHERE a.lvl < 100
    )
    SELECT EXISTS (SELECT 1 FROM ancestors WHERE id = NEW.id) INTO v_cycle;

    IF v_cycle THEN
        RAISE EXCEPTION 'الدورة غير مسموحة: التصنيف % لا يمكن أن يصبح تحت سليل من نفسه', NEW.id
            USING ERRCODE = 'check_violation';
    END IF;

    SELECT depth INTO v_parent_depth FROM categories WHERE id = NEW.parent_id;
    NEW.depth := COALESCE(v_parent_depth, 0) + 1;
    RETURN NEW;
END;
$function$


-- public.fn_categories_recompute_descendants()
CREATE OR REPLACE FUNCTION public.fn_categories_recompute_descendants()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
    IF NEW.parent_id IS DISTINCT FROM OLD.parent_id THEN
        WITH RECURSIVE sub AS (
            SELECT id, NEW.depth::int AS d FROM categories WHERE id = NEW.id
            UNION ALL
            SELECT c.id, s.d + 1
              FROM categories c JOIN sub s ON c.parent_id = s.id
             WHERE s.d < 100
        )
        UPDATE categories c
           SET depth = s.d::smallint
          FROM sub s
         WHERE c.id = s.id
           AND c.id <> NEW.id
           AND c.depth <> s.d;
    END IF;
    RETURN NULL;
END;
$function$


-- public.fn_category_breadcrumb(p_id uuid)
CREATE OR REPLACE FUNCTION public.fn_category_breadcrumb(p_id uuid)
 RETURNS TABLE(id uuid, name character varying, lvl integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
            WITH RECURSIVE up AS (
                SELECT c.id, c.parent_id, c.name, 0 AS lvl FROM categories c WHERE c.id = p_id
                UNION ALL
                SELECT c.id, c.parent_id, c.name, u.lvl + 1
                  FROM categories c JOIN up u ON c.id = u.parent_id
            )
            SELECT id, name, lvl FROM up ORDER BY lvl DESC
        $function$


-- public.fn_category_subtree(p_root_id uuid)
CREATE OR REPLACE FUNCTION public.fn_category_subtree(p_root_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, parent_id uuid, name character varying, slug character varying, depth smallint, lvl integer, path text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
            WITH RECURSIVE tree AS (
                SELECT c.id, c.parent_id, c.name, c.slug, c.depth, 1 AS lvl, c.name::TEXT AS path
                  FROM categories c
                 WHERE c.deleted_at IS NULL
                   AND ((p_root_id IS NULL AND c.parent_id IS NULL) OR c.id = p_root_id)
                UNION ALL
                SELECT c.id, c.parent_id, c.name, c.slug, c.depth, t.lvl + 1,
                       t.path || ' / ' || c.name
                  FROM categories c JOIN tree t ON c.parent_id = t.id
                 WHERE c.deleted_at IS NULL
            )
            SELECT * FROM tree ORDER BY path
        $function$


-- public.fn_set_updated_at()
CREATE OR REPLACE FUNCTION public.fn_set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$function$


-- public.guard_single_live_subscription()
CREATE OR REPLACE FUNCTION public.guard_single_live_subscription()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
    if new.status in ('trialing', 'active') and exists (
        select 1 from public.account_subscriptions s
        where s.user_id = new.user_id
          and s.status in ('trialing', 'active')
          and s.id <> new.id
    ) then
        raise exception 'لديك اشتراك قائم بالفعل. ألغِه قبل الاشتراك في خطة أخرى.';
    end if;
    return new;
end;
$function$


-- public.has_platform_permission(p_permission text)
CREATE OR REPLACE FUNCTION public.has_platform_permission(p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select private.has_platform_permission(p_permission);
$function$


-- public.inventory_discrepancies(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.inventory_discrepancies(p_workspace_id uuid)
 RETURNS TABLE(product_id uuid, variant_id uuid, product_name text, variant_label text, catalog_stock integer, branch_stock integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (private.is_platform_admin() or private.has_workspace_permission(p_workspace_id, 'inventory.view')) then
    raise exception 'inventory permission required' using errcode = '42501';
  end if;
  return query
    select v.product_id, v.id, p.name_ar, concat_ws(' / ', v.size_label, v.color_label), v.stock_quantity, coalesce(sum(i.quantity), 0)::int
    from public.product_variants v
    join public.products p on p.id = v.product_id and p.store_id = p_workspace_id
    left join public.store_branch_inventory i on i.variant_id = v.id
    where v.is_active
    group by v.id, p.name_ar, v.size_label, v.color_label, v.stock_quantity
    having v.stock_quantity <> coalesce(sum(i.quantity), 0)
    union all
    select p.id, null::uuid, p.name_ar, ''::text, p.stock_quantity, coalesce(sum(i.quantity), 0)::int
    from public.products p
    left join public.store_branch_inventory i on i.product_id = p.id and i.variant_id is null
    where p.store_id = p_workspace_id and not exists (select 1 from public.product_variants v where v.product_id = p.id and v.is_active)
    group by p.id, p.name_ar, p.stock_quantity
    having p.stock_quantity <> coalesce(sum(i.quantity), 0);
end;
$function$


-- public.is_backend_caller()
CREATE OR REPLACE FUNCTION public.is_backend_caller()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(current_setting('role', true), 'none')
         in ('none', 'postgres', 'service_role', 'supabase_admin', 'dashboard_user');
$function$


-- public.list_active_stores()
CREATE OR REPLACE FUNCTION public.list_active_stores()
 RETURNS TABLE(id uuid, name text, slug text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select w.id, w.name::text, w.slug::text from public.workspaces w
  where w.status = 'active' and w.workspace_type = 'store'
  order by w.name limit 200;
$function$


-- public.list_workspace_reviews()
CREATE OR REPLACE FUNCTION public.list_workspace_reviews()
 RETURNS TABLE(workspace_id uuid, name text, status text, owner_user_id uuid, owner_email text, owner_display_name text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
                        begin
                          if auth.uid() is null or not private.is_platform_admin() then
                              raise exception 'لا تملك صلاحية مراجعة المتاجر.';
                                end if;

                                  return query
                                      select w.id,
                                                 w.name::text,
                                                            w.status::text,
                                                                       w.owner_user_id,
                                                                                  coalesce(p.email, ''),
                                                                                             coalesce(p.display_name, ''),
                                                                                                        w.created_at
                                                                                                            from public.workspaces w
                                                                                                                left join public.profiles p on p.id = w.owner_user_id
                                                                                                                    where w.workspace_type = 'store'
                                                                                                                          and w.status in ('pending', 'pending_review', 'suspended')
                                                                                                                              order by w.created_at asc
                                                                                                                                  limit 200;
                                                                                                                                  end;
                                                                                                                                  $function$


-- public.mark_all_notifications_read()
CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
 RETURNS integer
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  with u as (update public.notifications set is_read = true
             where user_id = (select auth.uid()) and not is_read returning 1)
  select count(*)::int from u
$function$


-- public.my_account_context()
CREATE OR REPLACE FUNCTION public.my_account_context()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'user_id',p.id,'email',p.email,'display_name',p.display_name,'role',p.role,
    'account_status',p.account_status,'is_verified',p.is_verified,
    'is_developer',private.is_developer(),'is_admin',private.is_platform_admin()
  )
  from public.profiles p where p.id=(select auth.uid());
$function$


-- public.my_workspace_permissions(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.my_workspace_permissions(p_workspace_id uuid)
 RETURNS text[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(pc.code order by pc.code),array[]::text[])
  from public.permission_catalog pc
  where pc.is_active and private.has_workspace_permission(p_workspace_id,pc.code);
$function$


-- public.my_workspaces()
CREATE OR REPLACE FUNCTION public.my_workspaces()
 RETURNS TABLE(workspace_id uuid, name text, workspace_type text, status text, member_role text, is_owner boolean, effective_permissions text[])
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select w.id,w.name,w.workspace_type,w.status,
    case when private.is_platform_admin() then 'system_admin' else m.member_role end,
    coalesce(m.member_role='owner',false),
    coalesce((
      select array_agg(p.permission_code order by p.permission_code)
      from (
        select rp.permission_code
        from public.workspace_role_permissions rp
        where rp.member_role=m.member_role
          and not exists (
            select 1 from public.workspace_member_permissions ov
            where ov.membership_id=m.id and ov.permission_code=rp.permission_code and not ov.allowed
          )
        union
        select ov.permission_code
        from public.workspace_member_permissions ov
        where ov.membership_id=m.id and ov.allowed
      ) p
    ),array[]::text[])
  from public.workspaces w
  left join public.workspace_members m
    on m.workspace_id=w.id and m.user_id=(select auth.uid()) and m.status in ('active','pending')
  where (m.id is not null or private.is_platform_admin())
    and w.status<>'closed'
  order by w.created_at desc;
$function$


-- public.normalize_ar(p text)
CREATE OR REPLACE FUNCTION public.normalize_ar(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO ''
AS $function$
  select lower(translate(
    regexp_replace(coalesce(p, ''), E'[\\u064B-\\u065F\\u0670\\u0640]', '', 'g'),
    'أإآٱىةؤئ٠١٢٣٤٥٦٧٨٩', 'اااايهوي0123456789'))
$function$


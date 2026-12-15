-- Generated from live PostgreSQL catalogs for Supabase project cceszlvajepbwfqfzphj.
-- Snapshot date: 2026-12-16
-- Functions 101–200 of 215; sorted by schema, name, and identity arguments.
-- This is a source snapshot, not a complete database restore migration.
-- It requires referenced schemas, types, tables, roles, extensions, and grants to exist first.

-- public.place_order(p_address_id uuid, p_payment_method text, p_customer_note text, p_coupon_code text)
CREATE OR REPLACE FUNCTION public.place_order(p_address_id uuid, p_payment_method text DEFAULT 'cash_on_delivery'::text, p_customer_note text DEFAULT ''::text, p_coupon_code text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.place_order(p_address_id, p_payment_method, p_customer_note, p_coupon_code) $function$


-- public.preview_coupon(p_store_id uuid, p_code text, p_subtotal bigint)
CREATE OR REPLACE FUNCTION public.preview_coupon(p_store_id uuid, p_code text, p_subtotal bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when (select auth.uid()) is null
              then jsonb_build_object('valid', false, 'reason', 'auth_required')
              else private.compute_coupon(p_store_id, p_code, (select auth.uid()), p_subtotal, false) end
$function$


-- public.protect_profile_role()
CREATE OR REPLACE FUNCTION public.protect_profile_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_admin boolean := false;
begin
  if new.role is distinct from old.role then
    begin
      v_admin := private.is_platform_admin();
    exception when others then
      v_admin := false;
    end;
    if not v_admin
       and current_user not in ('postgres','service_role','supabase_admin')
       and coalesce((select auth.role()), '') <> 'service_role' then
      new.role := old.role;
    end if;
  end if;
  return new;
end $function$


-- public.record_app_activity(p_action text, p_target_type text, p_target_id uuid)
CREATE OR REPLACE FUNCTION public.record_app_activity(p_action text, p_target_type text DEFAULT 'app'::text, p_target_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := auth.uid();
  v_recent_events integer;
begin
  perform private.assert_registered_user();
  if v_actor is null then
    return false;
  end if;

  if p_action not in (
    'app.screen_view', 'catalog.product_view', 'catalog.search',
    'session.signed_in', 'session.signed_out', 'account.profile_updated',
    'cart.item_changed', 'favorite.changed', 'address.saved',
    'order.placed', 'order.cancelled', 'support.ticket_created',
    'product.created', 'offer.created', 'campaign.created'
  ) then
    raise exception 'Unsupported activity action';
  end if;

  if p_target_type not in (
    'app', 'session', 'account', 'product', 'search', 'cart',
    'favorite', 'address', 'order', 'support', 'offer', 'campaign'
  ) then
    raise exception 'Unsupported activity target';
  end if;

  select count(*) into v_recent_events
  from public.audit_log a
  where a.actor_user_id = v_actor
    and a.created_at > now() - interval '1 hour';
  if v_recent_events >= 300 then
    return false;
  end if;

  insert into public.audit_log(actor_user_id, action, target_type, target_id, details)
  values(v_actor, p_action, p_target_type, p_target_id, '{}'::jsonb);
  return true;
end;
$function$


-- public.record_order_payment(p_order_id uuid, p_amount_yer bigint, p_method text, p_reference text)
CREATE OR REPLACE FUNCTION public.record_order_payment(p_order_id uuid, p_amount_yer bigint, p_method text, p_reference text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_order public.orders%rowtype;
  v_total bigint;
  v_paid bigint;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.store_id is null then
    raise exception 'store order not found';
  end if;
  if not private.is_platform_admin()
     and not private.has_workspace_permission(v_order.store_id, 'orders.manage') then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  if v_order.status = 'cancelled' then
    raise exception 'cannot record a payment for a cancelled order';
  end if;
  if p_amount_yer is null or p_amount_yer <= 0 then
    raise exception 'payment amount must be positive';
  end if;
  if p_method is null or p_method not in ('cash_on_delivery','bank_transfer','card') then
    raise exception 'unsupported payment method';
  end if;
  v_total := coalesce(v_order.total_yer,
                      v_order.subtotal_yer - v_order.discount_yer + coalesce(v_order.shipping_yer, 0));
  select coalesce(sum(p.amount_yer), 0) into v_paid
  from public.order_payments p where p.order_id = p_order_id and p.status = 'collected';
  if v_paid + p_amount_yer > v_total then
    raise exception 'payment exceeds the order total';
  end if;
  insert into public.order_payments(order_id, workspace_id, amount_yer, method, reference, collected_by)
  values (p_order_id, v_order.store_id, p_amount_yer, p_method, coalesce(btrim(p_reference), ''), v_uid)
  returning id into v_id;
  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (v_uid, v_order.store_id, 'order.payment_recorded', 'order', p_order_id,
          jsonb_build_object('payment_id', v_id, 'amount_yer', p_amount_yer, 'method', p_method));
  return v_id;
end;
$function$


-- public.record_order_return_refund(p_return_id uuid, p_reference text)
CREATE OR REPLACE FUNCTION public.record_order_return_refund(p_return_id uuid, p_reference text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_store_id uuid;
begin
  select r.store_id into v_store_id
  from public.order_returns r
  where r.id = p_return_id and r.status = 'approved' and r.refund_status = 'pending'
  for update;
  if not found then
    raise exception 'approved return with a pending refund not found';
  end if;
  if v_uid is null or (
    not private.is_platform_admin()
    and not private.has_workspace_permission(v_store_id, 'orders.manage')
  ) then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_reference, ''))) = 0 then
    raise exception 'refund reference is required';
  end if;

  update public.order_returns
  set refund_status = 'refunded',
      refund_reference = btrim(p_reference),
      refund_marked_at = now(),
      refund_marked_by = v_uid
  where id = p_return_id;
  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values(v_uid, v_store_id, 'order.return_refunded', 'order_return', p_return_id,
         jsonb_build_object('reference', btrim(p_reference)));
  return true;
end;
$function$


-- public.related_products(p_product_id uuid, p_limit integer)
CREATE OR REPLACE FUNCTION public.related_products(p_product_id uuid, p_limit integer DEFAULT 12)
 RETURNS SETOF products_priced
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select pp.*
  from public.products_priced pp
  join public.products base on base.id = p_product_id
  where pp.is_published and pp.id <> base.id
    and (pp.category_id = base.category_id
         or pp.category_id in (select c.id from public.categories c
                               where c.parent_id is not null
                                 and c.parent_id = (select c2.parent_id from public.categories c2 where c2.id = base.category_id)))
  order by (pp.category_id = base.category_id) desc,
           (pp.brand is not null and pp.brand is not distinct from base.brand) desc,
           (pp.gender is not distinct from base.gender) desc,
           pp.sales_count desc, pp.average_rating desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30)
$function$


-- public.request_order_return(p_order_id uuid, p_items jsonb, p_reason text, p_customer_note text)
CREATE OR REPLACE FUNCTION public.request_order_return(p_order_id uuid, p_items jsonb, p_reason text, p_customer_note text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_order public.orders%rowtype;
  v_delivered_at timestamptz;
  v_return_id uuid;
  v_item record;
  v_requested record;
  v_already_returned integer;
  v_refund bigint;
  v_total_refund bigint := 0;
  v_item_count integer;
begin
  perform private.assert_registered_user();
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'return items must be a JSON array';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'at least one item is required';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'return reason is required';
  end if;

  select * into v_order
  from public.orders o
  where o.id = p_order_id and o.user_id = v_uid
  for update;
  if not found or v_order.store_id is null then
    raise exception 'order not found';
  end if;
  if v_order.status <> 'delivered' then
    raise exception 'only delivered orders can be returned';
  end if;
  select max(e.created_at) into v_delivered_at
  from public.order_events e
  where e.order_id = p_order_id and e.status = 'delivered';
  if v_delivered_at is null
     or v_delivered_at > now()
     or v_delivered_at + interval '3 days' < now() then
    raise exception 'the return period is three days from delivery';
  end if;
  if v_order.subtotal_yer <= 0 then
    raise exception 'order subtotal is invalid for refund calculation';
  end if;

  select count(*) into v_item_count
  from (
    select x.order_item_id
    from jsonb_to_recordset(p_items) as x(order_item_id uuid, quantity integer)
    where x.order_item_id is not null and x.quantity is not null and x.quantity > 0
    group by x.order_item_id
  ) requested_items;
  if v_item_count = 0 or exists (
    select 1
    from jsonb_to_recordset(p_items) as x(order_item_id uuid, quantity integer)
    where x.order_item_id is null or x.quantity is null or x.quantity <= 0
  ) then
    raise exception 'each return item requires a valid item id and positive quantity';
  end if;

  insert into public.order_returns(
    order_id, user_id, store_id, reason, customer_note, refund_status
  )
  values(
    p_order_id, v_uid, v_order.store_id, btrim(p_reason),
    coalesce(p_customer_note, ''), 'pending'
  )
  returning id into v_return_id;

  for v_requested in
    select x.order_item_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(order_item_id uuid, quantity integer)
    group by x.order_item_id
  loop
    select oi.* into v_item
    from public.order_items oi
    where oi.id = v_requested.order_item_id and oi.order_id = p_order_id
    for update;
    if not found then
      raise exception 'return item does not belong to this order';
    end if;

    select coalesce(sum(ri.quantity), 0) into v_already_returned
    from public.order_return_items ri
    join public.order_returns r on r.id = ri.return_id
    where ri.order_item_id = v_item.id
      and r.status in ('requested', 'approved');
    if v_already_returned + v_requested.quantity > v_item.quantity then
      raise exception 'return quantity exceeds the unreturned quantity';
    end if;

    v_refund := floor(
      v_item.unit_price_yer::numeric
      * v_requested.quantity
      * greatest(v_order.subtotal_yer - v_order.discount_yer, 0)::numeric
      / v_order.subtotal_yer
    )::bigint;
    insert into public.order_return_items(return_id, order_item_id, quantity, refund_amount_yer)
    values(v_return_id, v_item.id, v_requested.quantity, v_refund);
    v_total_refund := v_total_refund + v_refund;
  end loop;

  update public.order_returns
  set refund_amount_yer = v_total_refund,
      refund_status = case when v_total_refund = 0 then 'not_required' else 'pending' end
  where id = v_return_id;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values(v_uid, v_order.store_id, 'order.return_requested', 'order_return', v_return_id,
         jsonb_build_object('order_id', p_order_id, 'refund_amount_yer', v_total_refund));
  return v_return_id;
end;
$function$


-- public.request_workspace_role(p_requested_role text, p_workspace_id uuid, p_full_name text, p_phone text, p_note text)
CREATE OR REPLACE FUNCTION public.request_workspace_role(p_requested_role text, p_workspace_id uuid DEFAULT NULL::uuid, p_full_name text DEFAULT ''::text, p_phone text DEFAULT NULL::text, p_note text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.request_workspace_role(p_requested_role,p_workspace_id,p_full_name,p_phone,p_note) $function$


-- public.review_account_request(p_request_id uuid, p_approve boolean, p_note text)
CREATE OR REPLACE FUNCTION public.review_account_request(p_request_id uuid, p_approve boolean, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_request public.account_requests%rowtype;
  v_uid uuid := (select auth.uid());
  v_platform_user_manager boolean := false;
  v_platform_merchant_approver boolean := false;
  v_can_team boolean := false;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  v_platform_user_manager :=
    private.is_platform_admin()
    and private.has_platform_permission('platform.users.manage');

  v_platform_merchant_approver :=
    private.is_platform_admin()
    and private.has_platform_permission('platform.merchants.approve');

  select *
    into v_request
    from public.account_requests
   where id = p_request_id
   for update;

  if not found or v_request.status <> 'pending' then
    raise exception 'request unavailable';
  end if;

  if v_request.workspace_id is null then
    if v_request.requested_role = 'merchant' then
      if not v_platform_merchant_approver then
        raise exception 'merchant approval permission required' using errcode = '42501';
      end if;
    elsif not v_platform_user_manager then
      raise exception 'platform user-management permission required' using errcode = '42501';
    end if;
  else
    v_can_team :=
      not private.is_platform_admin()
      and private.has_workspace_permission(v_request.workspace_id, 'team.manage');

    if not (v_platform_user_manager or v_can_team) then
      raise exception 'team manager permission required' using errcode = '42501';
    end if;
    if v_request.requested_role = 'merchant' then
      raise exception 'merchant account requests cannot be scoped to a store';
    end if;
  end if;

  if p_approve then
    if v_request.workspace_id is null then
      update public.profiles p
         set role = case
                      when coalesce(p.role, 'customer') = 'customer'
                        then v_request.requested_role
                      else p.role
                    end,
             account_type = case
                              when coalesce(p.account_type, 'individual') = 'individual'
                                then v_request.requested_role
                              else p.account_type
                            end,
             account_status = 'active',
             is_verified = case
                             when v_request.requested_role = 'merchant' then true
                             else p.is_verified
                           end,
             updated_at = now()
       where p.id = v_request.user_id;
    else
      insert into public.workspace_members(
        workspace_id, user_id, member_role, status, invited_by
      )
      values (
        v_request.workspace_id, v_request.user_id,
        v_request.requested_role, 'active', v_uid
      )
      on conflict (workspace_id, user_id) do update
        set member_role = excluded.member_role,
            status = 'active',
            invited_by = excluded.invited_by;
    end if;

    update public.account_requests
       set status = 'approved',
           reviewed_by = v_uid,
           reviewed_at = now(),
           review_note = coalesce(p_note, '')
     where id = p_request_id;
  else
    update public.account_requests
       set status = 'rejected',
           reviewed_by = v_uid,
           reviewed_at = now(),
           review_note = coalesce(p_note, '')
     where id = p_request_id;

    if v_request.workspace_id is null then
      update public.profiles
         set account_status = 'rejected',
             updated_at = now()
       where id = v_request.user_id;
    end if;
  end if;

  insert into public.audit_log(
    actor_user_id, workspace_id, action, target_type, target_id, details
  )
  values (
    v_uid,
    v_request.workspace_id,
    case when p_approve then 'role_request.approved' else 'role_request.rejected' end,
    'account_request',
    p_request_id,
    jsonb_build_object('requested_role', v_request.requested_role)
  );
end;
$function$


-- public.review_order_return(p_return_id uuid, p_decision text, p_note text)
CREATE OR REPLACE FUNCTION public.review_order_return(p_return_id uuid, p_decision text, p_note text DEFAULT ''::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_return public.order_returns%rowtype;
  v_order public.orders%rowtype;
  v_branch_id uuid;
  v_item record;
  v_stock integer;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'decision must be approve or reject';
  end if;

  select * into v_return
    from public.order_returns r
   where r.id = p_return_id
   for update;
  if not found then
    raise exception 'return request not found';
  end if;
  if not private.is_platform_admin()
     and not private.has_workspace_permission(v_return.store_id, 'orders.manage') then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  if v_return.status <> 'requested' then
    raise exception 'return request has already been reviewed';
  end if;

  select * into v_order
    from public.orders o
   where o.id = v_return.order_id
   for update;
  if not found or v_order.status <> 'delivered' then
    raise exception 'return requires a delivered order';
  end if;

  if p_decision = 'reject' then
    update public.order_returns
       set status = 'rejected',
           review_note = coalesce(p_note, ''),
           reviewed_at = now(),
           reviewed_by = v_uid
     where id = p_return_id;
  else
    if v_order.fulfillment_branch_id is not null and exists (
      select 1
        from public.store_branches b
       where b.id = v_order.fulfillment_branch_id
         and b.workspace_id = v_return.store_id
         and b.is_active
    ) then
      v_branch_id := v_order.fulfillment_branch_id;
    else
      select b.id into v_branch_id
        from public.store_branches b
       where b.workspace_id = v_return.store_id
         and b.is_primary
         and b.is_active
       order by b.id
       limit 1;
    end if;

    if v_branch_id is null then
      raise exception 'no active branch is available for returned inventory';
    end if;

    for v_item in
      select ri.quantity, ri.refund_amount_yer, oi.product_id, oi.variant_id,
             oi.id as order_item_id
        from public.order_return_items ri
        join public.order_items oi on oi.id = ri.order_item_id
       where ri.return_id = p_return_id
       order by oi.product_id, oi.variant_id
    loop
      if v_item.variant_id is null then
        update public.products
           set stock_quantity = stock_quantity + v_item.quantity,
               updated_at = now()
         where id = v_item.product_id
           and store_id = v_return.store_id
        returning stock_quantity into v_stock;

        if not found then
          raise exception 'product for return item no longer exists in this store';
        end if;

        insert into public.store_branch_inventory(
          workspace_id, branch_id, product_id, variant_id, quantity
        )
        values (
          v_return.store_id, v_branch_id, v_item.product_id, null, v_item.quantity
        )
        on conflict (branch_id, product_id) where variant_id is null
        do update
          set quantity = public.store_branch_inventory.quantity + excluded.quantity,
              updated_at = now();
      else
        update public.product_variants pv
           set stock_quantity = pv.stock_quantity + v_item.quantity
          from public.products p
         where pv.id = v_item.variant_id
           and pv.product_id = v_item.product_id
           and p.id = pv.product_id
           and p.store_id = v_return.store_id
        returning pv.stock_quantity into v_stock;

        if not found then
          raise exception 'variant for return item no longer exists in this store';
        end if;

        insert into public.store_branch_inventory(
          workspace_id, branch_id, product_id, variant_id, quantity
        )
        values (
          v_return.store_id, v_branch_id, v_item.product_id, v_item.variant_id, v_item.quantity
        )
        on conflict (branch_id, product_id, variant_id) where variant_id is not null
        do update
          set quantity = public.store_branch_inventory.quantity + excluded.quantity,
              updated_at = now();
      end if;

      insert into public.inventory_movements(
        workspace_id, branch_id, product_id, variant_id, actor_user_id,
        quantity_delta, reason, note, order_id
      )
      values (
        v_return.store_id, v_branch_id, v_item.product_id, v_item.variant_id,
        v_uid, v_item.quantity, 'return_approved',
        'إعادة المخزون إلى الفرع بعد الموافقة على الإرجاع', v_return.order_id
      );
    end loop;

    update public.order_returns
       set status = 'approved',
           review_note = coalesce(p_note, ''),
           reviewed_at = now(),
           reviewed_by = v_uid
     where id = p_return_id;
  end if;

  insert into public.audit_log(
    actor_user_id, workspace_id, action, target_type, target_id, details
  )
  values (
    v_uid, v_return.store_id, 'order.return_reviewed', 'order_return', p_return_id,
    jsonb_build_object('decision', p_decision, 'note', coalesce(p_note, ''))
  );

  return true;
end;
$function$


-- public.review_payment_proof(p_proof_id uuid, p_decision text, p_note text)
CREATE OR REPLACE FUNCTION public.review_payment_proof(p_proof_id uuid, p_decision text, p_note text DEFAULT ''::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_proof public.payment_proofs%rowtype; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject') then raise exception 'decision must be approve or reject'; end if;
  select * into v_proof from public.payment_proofs where id = p_proof_id for update;
  if not found then raise exception 'الإيصال غير موجود'; end if;
  if not (private.is_platform_admin() or private.has_workspace_permission(v_proof.store_id,'orders.manage')) then
    raise exception 'order management permission required' using errcode='42501';
  end if;
  if v_proof.status <> 'pending' then raise exception 'تمت مراجعة هذا الإيصال سابقاً'; end if;

  update public.payment_proofs
     set status = case when p_decision='approve' then 'approved' else 'rejected' end,
         review_note = coalesce(p_note,''), reviewed_by = v_uid, reviewed_at = now()
   where id = p_proof_id;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (v_uid, v_proof.store_id, 'payment_proof.reviewed', 'payment_proof', p_proof_id,
          jsonb_build_object('decision', p_decision, 'order_id', v_proof.order_id));
  return true;
end $function$


-- public.review_workspace(p_workspace_id uuid, p_status text, p_note text)
CREATE OR REPLACE FUNCTION public.review_workspace(p_workspace_id uuid, p_status text, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.review_workspace(p_workspace_id,p_status,p_note) $function$


-- public.rls_auto_enable()
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$


-- public.search_products(p_query text, p_category uuid, p_min_price bigint, p_max_price bigint, p_size text, p_color text, p_gender text, p_condition text, p_sort text, p_limit integer, p_offset integer, p_store_id uuid)
CREATE OR REPLACE FUNCTION public.search_products(p_query text DEFAULT NULL::text, p_category uuid DEFAULT NULL::uuid, p_min_price bigint DEFAULT NULL::bigint, p_max_price bigint DEFAULT NULL::bigint, p_size text DEFAULT NULL::text, p_color text DEFAULT NULL::text, p_gender text DEFAULT NULL::text, p_condition text DEFAULT NULL::text, p_sort text DEFAULT 'newest'::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0, p_store_id uuid DEFAULT NULL::uuid)
 RETURNS SETOF products_priced
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as raw,
           '%' || replace(replace(replace(public.normalize_ar(nullif(btrim(coalesce(p_query, '')), '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat
  )
  select pp.*
  from public.products_priced pp, q
  where pp.is_published
    and (p_store_id is null or pp.store_id = p_store_id)
    and (q.raw is null
         or public.normalize_ar(pp.name_ar) like q.pat
         or lower(coalesce(pp.name_en, '')) like q.pat
         or lower(coalesce(pp.brand, '')) like q.pat
         or public.normalize_ar(pp.colors) like q.pat)
    and (p_category is null or pp.category_id = p_category
         or pp.category_id in (select c.id from public.categories c where c.parent_id = p_category))
    and (p_min_price is null or pp.final_price_yer >= p_min_price)
    and (p_max_price is null or pp.final_price_yer <= p_max_price)
    and (p_gender is null or pp.gender = p_gender)
    and (p_condition is null or pp.condition = p_condition)
    and ((p_size is null and p_color is null) or exists (
          select 1 from public.product_variants v
          where v.product_id = pp.id and v.is_active and v.stock_quantity > 0
            and (p_size is null or v.size_label = p_size)
            and (p_color is null or v.color_label = p_color)))
  order by
    case when p_sort = 'price_asc'  then pp.final_price_yer end asc,
    case when p_sort = 'price_desc' then pp.final_price_yer end desc,
    case when p_sort = 'rating'     then pp.average_rating end desc,
    case when p_sort = 'popular'    then pp.sales_count end desc,
    case when p_sort = 'relevance' and q.raw is not null
         then (case when public.normalize_ar(pp.name_ar) like substr(q.pat, 2) then 0 else 1 end) end asc,
    pp.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0)
$function$


-- public.search_suggestions(p_prefix text, p_limit integer)
CREATE OR REPLACE FUNCTION public.search_suggestions(p_prefix text, p_limit integer DEFAULT 8)
 RETURNS TABLE(suggestion text, kind text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with q as (
    select replace(replace(replace(public.normalize_ar(btrim(p_prefix)), '\', '\\'), '%', '\%'), '_', '\_') as n
    where char_length(btrim(coalesce(p_prefix, ''))) >= 2
  )
  select s.suggestion, s.kind from (
    select p.name_ar as suggestion, 'product'::text as kind, max(p.sales_count) as score
    from public.products p, q
    where p.is_published and public.normalize_ar(p.name_ar) like '%' || q.n || '%'
    group by p.name_ar
    union all
    select p.brand, 'brand'::text, max(p.sales_count) + 1000000
    from public.products p, q
    where p.is_published and p.brand is not null and lower(p.brand) like '%' || lower(q.n) || '%'
    group by p.brand
  ) s
  order by s.score desc, s.suggestion
  limit least(greatest(coalesce(p_limit, 8), 1), 20)
$function$


-- public.set_order_shipping(p_order_id uuid, p_shipping_yer bigint)
CREATE OR REPLACE FUNCTION public.set_order_shipping(p_order_id uuid, p_shipping_yer bigint)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.set_order_shipping(p_order_id, p_shipping_yer) $function$


-- public.set_order_tracking(p_order_id uuid, p_carrier text, p_tracking_number text)
CREATE OR REPLACE FUNCTION public.set_order_tracking(p_order_id uuid, p_carrier text, p_tracking_number text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.set_order_tracking(p_order_id, p_carrier, p_tracking_number) $function$


-- public.set_platform_role(p_user_id uuid, p_role text)
CREATE OR REPLACE FUNCTION public.set_platform_role(p_user_id uuid, p_role text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.set_platform_role(p_user_id,p_role) $function$


-- public.set_workspace_member_permission(p_membership_id uuid, p_permission_code text, p_allowed boolean)
CREATE OR REPLACE FUNCTION public.set_workspace_member_permission(p_membership_id uuid, p_permission_code text, p_allowed boolean)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.set_workspace_member_permission(p_membership_id,p_permission_code,p_allowed) $function$


-- public.settle_platform_fees(p_workspace_id uuid, p_reference text)
CREATE OR REPLACE FUNCTION public.settle_platform_fees(p_workspace_id uuid, p_reference text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
  v_total bigint := 0;
  v_pending_reversal bigint := 0;
  v_reversal bigint := 0;
  v_remaining bigint := 0;
  v_apply bigint := 0;
  v_adj record;
  v_settlement uuid;
begin
  if v_uid is null or not private.is_platform_admin() then
    raise exception 'platform administrator permission required' using errcode = '42501';
  end if;
  if p_workspace_id is null then
    raise exception 'store is required';
  end if;
  if length(btrim(coalesce(p_reference, ''))) = 0 then
    raise exception 'settlement reference is required';
  end if;

  -- Serialize settlements for the same store, including concurrent credit allocation.
  perform pg_advisory_xact_lock(hashtextextended(p_workspace_id::text, 0));

  select count(*), coalesce(sum(f.fee_amount_yer), 0)
    into v_count, v_total
  from (
    select f1.id, f1.fee_amount_yer
      from public.platform_fees f1
     where f1.workspace_id = p_workspace_id
       and f1.status = 'accrued'
       and f1.settlement_id is null
       and f1.fee_amount_yer > 0
     for update
  ) f;

  if v_count = 0 then
    raise exception 'no accrued fees to settle for this store; unconsumed return credits remain available for the next settlement';
  end if;

  -- Return credits are eligible even when their original fee was settled earlier.
  select coalesce(sum(a.fee_reversal_yer - a.settled_fee_reversal_yer), 0)
    into v_pending_reversal
    from public.platform_fee_adjustments a
    join public.platform_fees f on f.id = a.fee_id
   where a.workspace_id = p_workspace_id
     and f.fee_amount_yer > 0
     and a.settled_fee_reversal_yer < a.fee_reversal_yer;

  -- A settlement cannot become negative. Any unused credit rolls forward.
  v_reversal := least(v_pending_reversal, v_total);

  insert into public.store_settlements(
    workspace_id, total_fee_yer, total_reversal_yer, net_fee_yer,
    fee_count, reference, settled_by
  )
  values (
    p_workspace_id, v_total, v_reversal, greatest(v_total - v_reversal, 0),
    v_count, btrim(p_reference), v_uid
  )
  returning id into v_settlement;

  update public.platform_fees
     set status = 'settled',
         settlement_id = v_settlement
   where workspace_id = p_workspace_id
     and status = 'accrued'
     and settlement_id is null
     and fee_amount_yer > 0;

  -- Consume applied credits in deterministic FIFO order; leave the remainder pending.
  v_remaining := v_reversal;
  for v_adj in
    select a.id,
           (a.fee_reversal_yer - a.settled_fee_reversal_yer) as pending_amount
      from public.platform_fee_adjustments a
      join public.platform_fees f on f.id = a.fee_id
     where a.workspace_id = p_workspace_id
       and f.fee_amount_yer > 0
       and a.settled_fee_reversal_yer < a.fee_reversal_yer
     order by a.created_at, a.id
     for update of a
  loop
    exit when v_remaining <= 0;
    v_apply := least(v_adj.pending_amount, v_remaining);

    update public.platform_fee_adjustments
       set settled_fee_reversal_yer = settled_fee_reversal_yer + v_apply
     where id = v_adj.id;

    v_remaining := v_remaining - v_apply;
  end loop;

  insert into public.audit_log(
    actor_user_id, workspace_id, action, target_type, target_id, details
  )
  values (
    v_uid, p_workspace_id, 'platform_fees.settled', 'store_settlement', v_settlement,
    jsonb_build_object(
      'fee_count', v_count,
      'total_fee_yer', v_total,
      'reversal_applied_yer', v_reversal,
      'reversal_pending_yer', greatest(v_pending_reversal - v_reversal, 0)
    )
  );

  return v_settlement;
end;
$function$


-- public.shipping_fee_for(p_store_id uuid, p_city text)
CREATE OR REPLACE FUNCTION public.shipping_fee_for(p_store_id uuid, p_city text)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select private.shipping_fee(p_store_id, p_city) $function$


-- public.store_public_profile(p_store_id uuid)
CREATE OR REPLACE FUNCTION public.store_public_profile(p_store_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'id', w.id, 'name', w.name, 'slug', w.slug, 'logo_url', w.logo_url, 'cover_url', w.cover_url, 'city', w.city,
    'products_count', (select count(*) from public.products p where p.store_id = w.id and p.is_published),
    'average_rating', coalesce((select round(avg(p.average_rating) filter (where p.review_count > 0)::numeric, 2)
                                from public.products p where p.store_id = w.id and p.is_published), 0),
    'sales_count', coalesce((select sum(p.sales_count) from public.products p where p.store_id = w.id and p.is_published), 0))
  from public.workspaces w
  where w.id = p_store_id and w.workspace_type = 'store' and w.status = 'active'
$function$


-- public.store_sales_report(p_workspace_id uuid, p_days integer)
CREATE OR REPLACE FUNCTION public.store_sales_report(p_workspace_id uuid, p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select private.store_sales_report(p_workspace_id, p_days) $function$


-- public.track_campaign_click(p_campaign_code text)
CREATE OR REPLACE FUNCTION public.track_campaign_click(p_campaign_code text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.track_campaign_click(p_campaign_code) $function$


-- public.transfer_store_branch_inventory(p_source_branch_id uuid, p_target_branch_id uuid, p_product_id uuid, p_variant_id uuid, p_quantity integer, p_note text)
CREATE OR REPLACE FUNCTION public.transfer_store_branch_inventory(p_source_branch_id uuid, p_target_branch_id uuid, p_product_id uuid, p_variant_id uuid, p_quantity integer, p_note text DEFAULT ''::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_workspace_id uuid;
  v_source_quantity integer;
  v_pending_quantity bigint;
  v_uid uuid := auth.uid();
begin
  if p_quantity is null or p_quantity <= 0 or p_quantity > 10000
     or p_source_branch_id = p_target_branch_id then
    raise exception 'invalid branch transfer';
  end if;

  select s.workspace_id into v_workspace_id
  from public.store_branches s
  join public.store_branches t
    on t.id = p_target_branch_id
   and t.workspace_id = s.workspace_id
   and t.is_active
  where s.id = p_source_branch_id and s.is_active;
  if v_workspace_id is null
     or not private.has_workspace_permission(v_workspace_id, 'inventory.manage') then
    raise exception 'inventory management permission required' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.products p where p.id = p_product_id and p.store_id = v_workspace_id
  ) then
    raise exception 'product does not belong to this store';
  end if;
  if p_variant_id is not null and not exists (
    select 1 from public.product_variants v where v.id = p_variant_id and v.product_id = p_product_id
  ) then
    raise exception 'variant does not belong to this product';
  end if;

  if p_variant_id is null then
    select i.quantity into v_source_quantity
    from public.store_branch_inventory i
    where i.branch_id = p_source_branch_id and i.product_id = p_product_id and i.variant_id is null
    for update;
  else
    select i.quantity into v_source_quantity
    from public.store_branch_inventory i
    where i.branch_id = p_source_branch_id and i.product_id = p_product_id and i.variant_id = p_variant_id
    for update;
  end if;
  if v_source_quantity is null then
    raise exception 'source branch has no inventory record';
  end if;

  select coalesce(sum(a.quantity), 0) into v_pending_quantity
  from public.order_branch_allocations a
  where a.workspace_id = v_workspace_id
    and a.product_id = p_product_id
    and a.variant_id is not distinct from p_variant_id
    and a.status = 'pending'
    and not a.is_legacy
    and not a.branch_stock_deducted;

  if v_source_quantity - v_pending_quantity < p_quantity then
    raise exception 'source branch inventory is reserved for pending orders';
  end if;

  update public.store_branch_inventory
  set quantity = quantity - p_quantity, updated_at = now()
  where branch_id = p_source_branch_id
    and product_id = p_product_id
    and variant_id is not distinct from p_variant_id
    and quantity >= p_quantity;
  if not found then
    raise exception 'insufficient source branch inventory';
  end if;

  if p_variant_id is null then
    insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
    values(v_workspace_id, p_target_branch_id, p_product_id, null, p_quantity)
    on conflict (branch_id, product_id) where variant_id is null
    do update set quantity = public.store_branch_inventory.quantity + excluded.quantity, updated_at = now();
  else
    insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
    values(v_workspace_id, p_target_branch_id, p_product_id, p_variant_id, p_quantity)
    on conflict (branch_id, product_id, variant_id) where variant_id is not null
    do update set quantity = public.store_branch_inventory.quantity + excluded.quantity, updated_at = now();
  end if;

  insert into public.inventory_movements(
    workspace_id, branch_id, product_id, variant_id, actor_user_id,
    quantity_delta, reason, note
  ) values
    (v_workspace_id, p_source_branch_id, p_product_id, p_variant_id, v_uid,
     -p_quantity, 'branch_transfer_out', coalesce(p_note, '')),
    (v_workspace_id, p_target_branch_id, p_product_id, p_variant_id, v_uid,
     p_quantity, 'branch_transfer_in', coalesce(p_note, ''));
  return true;
end;
$function$


-- public.update_workspace_order_status(p_order_id uuid, p_new_status text)
CREATE OR REPLACE FUNCTION public.update_workspace_order_status(p_order_id uuid, p_new_status text)
 RETURNS boolean
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select private.update_workspace_order_status(p_order_id,p_new_status) $function$


-- public.workspace_platform_fee_summary(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.workspace_platform_fee_summary(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'accrued_fee_yer',
      coalesce(sum(f.fee_amount_yer) filter (where f.status = 'accrued'), 0),
    'settled_fee_yer',
      coalesce(sum(f.fee_amount_yer) filter (where f.status = 'settled'), 0),
    'trial_exempt_sales_yer',
      coalesce(sum(f.sale_amount_yer) filter (where f.trial_exempt), 0),
    'reversals_yer',
      coalesce((
        select sum(a.fee_reversal_yer)
          from public.platform_fee_adjustments a
         where a.workspace_id = p_workspace_id
      ), 0),
    'pending_reversal_yer',
      coalesce((
        select sum(a.fee_reversal_yer - a.settled_fee_reversal_yer)
          from public.platform_fee_adjustments a
         where a.workspace_id = p_workspace_id
      ), 0),
    'settled_reversal_yer',
      coalesce((
        select sum(a.settled_fee_reversal_yer)
          from public.platform_fee_adjustments a
         where a.workspace_id = p_workspace_id
      ), 0)
  )
  from public.platform_fees f
  where f.workspace_id = p_workspace_id;
$function$


-- public.workspace_summary(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.workspace_summary(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select private.workspace_summary(p_workspace_id) $function$


-- public.workspace_team(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.workspace_team(p_workspace_id uuid)
 RETURNS TABLE(membership_id uuid, user_id uuid, display_name text, email text, member_role text, status text, effective_permissions text[])
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select * from private.workspace_team(p_workspace_id) $function$


-- public.zy_account_context()
CREATE OR REPLACE FUNCTION public.zy_account_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid  uuid := auth.uid();
  v_row  public.profiles%rowtype;
  v_role text;
  v_dev  boolean := false;
begin
  if v_uid is null then raise exception 'يجب تسجيل الدخول أولًا.'; end if;
  select * into v_row from public.profiles where id = v_uid;
  if not found then
    return jsonb_build_object('user_id',v_uid,'email','','display_name','','role','customer',
      'account_status','pending','account_type','individual','is_verified',false,
      'is_developer',false,'is_admin',false);
  end if;
  select exists(select 1 from private.developer_accounts d where d.user_id = v_uid) into v_dev;
  v_role := coalesce(nullif(v_row.role,''),'customer');
  return jsonb_build_object(
    'user_id', v_row.id, 'email', coalesce(v_row.email,''),
    'display_name', coalesce(v_row.display_name,''), 'role', v_role,
    'account_status', coalesce(v_row.account_status,'active'),
    'account_type', coalesce(v_row.account_type,'individual'),
    'is_verified', coalesce(v_row.is_verified,false),
    'is_developer', v_dev,
    'is_admin', v_dev or v_role in ('system_admin','admin')
  );
end;
$function$


-- public.zy_admin_audit(p_limit integer, p_target_type text)
CREATE OR REPLACE FUNCTION public.zy_admin_audit(p_limit integer DEFAULT 80, p_target_type text DEFAULT NULL::text)
 RETURNS TABLE(id bigint, action text, target_type text, target_id uuid, actor_email text, created_at timestamp with time zone, summary text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then raise exception 'لا تملك صلاحية لوحة المدير.'; end if;
  if not private.has_platform_permission('platform.audit.view') then
    raise exception 'هذه العملية تحتاج صلاحية: عرض سجل التدقيق.';
  end if;
  return query
    select a.id, a.action::text, a.target_type::text, a.target_id,
           coalesce(p.email, 'النظام')::text,
           a.created_at,
           (
             select string_agg(k || ': ' || coalesce(a.details->k->>'old', '—') || ' ← ' || coalesce(a.details->k->>'new', '—'), ' · ')
             from jsonb_object_keys(a.details) as k
             where k not in ('deleted_row')
           )::text
    from public.audit_log a
    left join public.profiles p on p.id = a.actor_user_id
    where (p_target_type is null or a.target_type = p_target_type)
      and a.action not like 'app.%'
    order by a.created_at desc, a.id desc
    limit greatest(coalesce(p_limit, 80), 1);
end;
$function$


-- public.zy_admin_categories()
CREATE OR REPLACE FUNCTION public.zy_admin_categories()
 RETURNS TABLE(id uuid, name_ar text, parent_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select c.id, c.name_ar, c.parent_id
  from public.categories c
  where c.is_active = true
  order by c.sort_order;
$function$


-- public.zy_admin_categories_all()
CREATE OR REPLACE FUNCTION public.zy_admin_categories_all()
 RETURNS TABLE(id uuid, name_ar text, parent_id uuid, is_active boolean, depth integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok()
     or not private.has_platform_permission('platform.settings.manage') then
    raise exception 'عرض جميع الأقسام يتطلب صلاحية إعدادات المنصة.';
  end if;

  return query
    select c.id, c.name_ar, c.parent_id, c.is_active, c.depth
      from public.categories c
     order by c.depth, c.sort_order, c.name_ar;
end;
$function$


-- public.zy_admin_coupons()
CREATE OR REPLACE FUNCTION public.zy_admin_coupons()
 RETURNS TABLE(coupon_id uuid, store_id uuid, store_name text, code text, discount_percent numeric, max_discount_yer bigint, min_subtotal_yer bigint, usage_limit integer, used_count integer, ends_at timestamp with time zone, is_active boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_platform_admin() then
    raise exception 'platform admin required' using errcode = '42501';
  end if;
  return query
    select c.id, c.workspace_id, coalesce(w.name, ''), c.code, c.discount_percent,
           c.max_discount_yer, coalesce(c.min_subtotal_yer, 0), coalesce(c.usage_limit, 0),
           coalesce(c.used_count, 0), c.ends_at, c.is_active
    from public.coupons c
    left join public.workspaces w on w.id = c.workspace_id
    order by c.created_at desc
    limit 300;
end;
$function$


-- public.zy_admin_notify_user(p_user_id uuid, p_title text, p_body text)
CREATE OR REPLACE FUNCTION public.zy_admin_notify_user(p_user_id uuid, p_title text, p_body text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then raise exception 'لا تملك صلاحية لوحة المدير.'; end if;
  if not private.has_platform_permission('platform.users.manage') then
    raise exception 'هذه العملية تحتاج صلاحية: إدارة مستخدمي المنصة.';
  end if;
  insert into public.notifications(user_id, type, title_ar, body_ar, is_read)
  values (p_user_id, 'admin', p_title, p_body, false);
  return 'أُرسل الإشعار.';
end;
$function$


-- public.zy_admin_ok()
CREATE OR REPLACE FUNCTION public.zy_admin_ok()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select private.is_platform_admin();
$function$


-- public.zy_admin_orders(p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_admin_orders(p_limit integer DEFAULT 80)
 RETURNS TABLE(id uuid, order_number text, buyer_email text, store_name text, status text, total_yer bigint, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then
    raise exception 'لا تملك صلاحية لوحة المدير.';
  end if;
  if not (
    private.has_platform_permission('orders.view_all')
    or private.has_platform_permission('platform.orders.manage')
  ) then
    raise exception 'هذه اللوحة تتطلب صلاحية عرض كل الطلبات أو إدارة طلبات المنصة.';
  end if;

  return query
    select o.id, o.order_number::text, coalesce(p.email,'')::text,
           coalesce(w.name,'')::text, o.status::text,
           coalesce(o.total_yer,0), o.created_at
      from public.orders o
      left join public.profiles p on p.id = o.user_id
      left join public.workspaces w on w.id = o.store_id
     order by o.created_at desc
     limit least(greatest(coalesce(p_limit,80),1),500);
end;
$function$


-- public.zy_admin_product_detail(p_product_id uuid)
CREATE OR REPLACE FUNCTION public.zy_admin_product_detail(p_product_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'id', p.id, 'name_ar', p.name_ar, 'description_ar', p.description_ar,
    'price_yer', p.price_yer, 'compare_at_price_yer', p.compare_at_price_yer,
    'stock_quantity', p.stock_quantity, 'category_id', p.category_id,
    'brand', p.brand, 'is_published', p.is_published, 'is_featured', p.is_featured,
    'images', to_jsonb(p.images), 'store_id', p.store_id, 'slug', p.slug)
  from public.products p
  where p.id = p_product_id
    and (p.is_published
         or private.is_platform_admin()
         or public.zy_owns_store(p.store_id)
         or private.has_workspace_permission(p.store_id, 'products.view'));
$function$


-- public.zy_admin_products(p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_admin_products(p_limit integer DEFAULT 120)
 RETURNS TABLE(id uuid, name_ar text, price_yer bigint, stock_quantity integer, is_featured boolean, is_published boolean, store_name text, image text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then
    raise exception 'لا تملك صلاحية لوحة المدير.';
  end if;
  if not private.has_platform_permission('products.moderate') then
    raise exception 'هذه اللوحة تتطلب صلاحية الإشراف على المنتجات.';
  end if;

  return query
    select pr.id, pr.name_ar, pr.price_yer, pr.stock_quantity,
           pr.is_featured, pr.is_published,
           coalesce(w.name,'')::text,
           coalesce(pr.images[1],'')::text,
           pr.created_at
      from public.products pr
      left join public.workspaces w on w.id = pr.store_id
     order by pr.created_at desc
     limit least(greatest(coalesce(p_limit,120),1),500);
end;
$function$


-- public.zy_admin_reports(p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_admin_reports(p_limit integer DEFAULT 100)
 RETURNS TABLE(id uuid, subject text, message text, status text, user_email text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then
    raise exception 'لا تملك صلاحية لوحة المدير.';
  end if;
  if not private.has_platform_permission('platform.support.manage') then
    raise exception 'هذه اللوحة تتطلب صلاحية إدارة الدعم.';
  end if;

  return query
    select t.id, t.subject::text, t.message::text, t.status::text,
           coalesce(p.email,'')::text, t.created_at
      from public.support_tickets t
      left join public.profiles p on p.id = t.user_id
     order by t.created_at desc
     limit least(greatest(coalesce(p_limit,100),1),500);
end;
$function$


-- public.zy_admin_resolve_ticket(p_ticket_id uuid, p_status text)
CREATE OR REPLACE FUNCTION public.zy_admin_resolve_ticket(p_ticket_id uuid, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then raise exception 'لا تملك صلاحية لوحة المدير.'; end if;
  if not private.has_platform_permission('platform.support.manage') then
    raise exception 'هذه العملية تحتاج صلاحية: إدارة الدعم.';
  end if;
  if p_status not in ('open','in_progress','resolved','closed') then
    raise exception 'حالة بلاغ غير صالحة: %', p_status;
  end if;
  update public.support_tickets set status = p_status, updated_at = now() where id = p_ticket_id;
  if not found then raise exception 'البلاغ غير موجود.'; end if;
  return 'تم تحديث حالة البلاغ إلى ' || p_status;
end;
$function$


-- public.zy_admin_returns()
CREATE OR REPLACE FUNCTION public.zy_admin_returns()
 RETURNS TABLE(return_id uuid, order_id uuid, order_number text, store_name text, customer_name text, status text, reason text, refund_amount_yer bigint, refund_status text, requested_at timestamp with time zone, customer_note text, review_note text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_platform_admin() then
    raise exception 'platform admin required' using errcode = '42501';
  end if;
  return query
    select r.id, r.order_id, coalesce(o.order_number, ''), coalesce(w.name, ''),
           coalesce(p.display_name, p.phone, 'زبون'),
           r.status, coalesce(r.reason, ''), coalesce(r.refund_amount_yer, 0),
           coalesce(r.refund_status, 'pending'), r.requested_at,
           coalesce(r.customer_note, ''), coalesce(r.review_note, '')
    from public.order_returns r
    left join public.orders o on o.id = r.order_id
    left join public.workspaces w on w.id = r.store_id
    left join public.profiles p on p.id = r.user_id
    order by r.requested_at desc
    limit 300;
end;
$function$


-- public.zy_admin_save_category(p_category_id uuid, p_name_ar text, p_parent_id uuid, p_sort_order integer, p_is_active boolean)
CREATE OR REPLACE FUNCTION public.zy_admin_save_category(p_category_id uuid DEFAULT NULL::uuid, p_name_ar text DEFAULT NULL::text, p_parent_id uuid DEFAULT NULL::uuid, p_sort_order integer DEFAULT NULL::integer, p_is_active boolean DEFAULT NULL::boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_id uuid; v_slug text; v_depth integer := 0;
begin
  if not public.zy_admin_ok() then raise exception 'لا تملك صلاحية لوحة المدير.'; end if;
  if not private.has_platform_permission('platform.settings.manage') then
    raise exception 'هذه العملية تحتاج صلاحية: إعدادات المنصة.';
  end if;
  if p_name_ar is not null and (length(btrim(p_name_ar)) < 2 or length(btrim(p_name_ar)) > 80) then
    raise exception 'اسم القسم يجب أن يكون بين حرفين و80 حرفًا.';
  end if;
  if p_parent_id is not null then
    select depth + 1 into v_depth from public.categories where id = p_parent_id;
    if v_depth is null then raise exception 'القسم الأب غير موجود.'; end if;
  end if;

  if p_category_id is null then
    if p_name_ar is null then raise exception 'اسم القسم مطلوب.'; end if;
    v_slug := 'cat-' || substr(md5(random()::text), 1, 10);
    insert into public.categories(parent_id, slug, name_ar, name, sort_order, is_active, depth)
    values (p_parent_id, v_slug, btrim(p_name_ar), btrim(p_name_ar),
            coalesce(p_sort_order, 100), coalesce(p_is_active, true), v_depth)
    returning id into v_id;
    return 'أُضيف القسم: ' || btrim(p_name_ar);
  end if;

  if p_category_id = p_parent_id then raise exception 'لا يمكن أن يكون القسم أبًا لنفسه.'; end if;
  if exists (select 1 from public.categories where parent_id = p_category_id and id = p_parent_id) then
    raise exception 'لا يمكن نقل قسم إلى أحد أبنائه.';
  end if;

  update public.categories set
    name_ar    = coalesce(nullif(btrim(p_name_ar), ''), name_ar),
    name       = coalesce(nullif(btrim(p_name_ar), ''), name),
    parent_id  = coalesce(p_parent_id, parent_id),
    sort_order = coalesce(p_sort_order, sort_order),
    is_active  = coalesce(p_is_active, is_active),
    depth      = case when p_parent_id is null then depth else v_depth end,
    updated_at = now()
  where id = p_category_id;

  if not found then raise exception 'القسم غير موجود.'; end if;
  return 'حُدّث القسم.';
end;
$function$


-- public.zy_admin_set_category_active(p_category_id uuid, p_active boolean)
CREATE OR REPLACE FUNCTION public.zy_admin_set_category_active(p_category_id uuid, p_active boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then raise exception 'لا تملك صلاحية لوحة المدير.'; end if;
  if not private.has_platform_permission('platform.settings.manage') then
    raise exception 'هذه العملية تحتاج صلاحية: إعدادات المنصة.';
  end if;
  if not p_active and exists (select 1 from public.products where category_id = p_category_id and is_published) then
    raise exception 'لا يمكن تعطيل قسم يحوي منتجات منشورة.';
  end if;
  update public.categories set is_active = p_active, updated_at = now() where id = p_category_id;
  if not found then raise exception 'القسم غير موجود.'; end if;
  return case when p_active then 'أُعيد تنشيط القسم.' else 'عُطّل القسم.' end;
end;
$function$


-- public.zy_admin_set_order_status(p_order_id uuid, p_status text)
CREATE OR REPLACE FUNCTION public.zy_admin_set_order_status(p_order_id uuid, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_old text;
  v_owner uuid;
  v_store uuid;
  v_valid boolean;
begin
  if not public.zy_admin_ok() then
    raise exception 'لا تملك صلاحية لوحة المدير.';
  end if;
  if not private.has_platform_permission('platform.orders.manage') then
    raise exception 'هذه العملية تحتاج صلاحية: إدارة طلبات المنصة.';
  end if;
  if p_status not in ('awaiting_confirmation','confirmed','preparing','shipped','delivered','cancelled') then
    raise exception 'حالة طلب غير صالحة: %', p_status;
  end if;

  select status,user_id,store_id
    into v_old,v_owner,v_store
  from public.orders
  where id=p_order_id
  for update;

  if v_old is null then
    raise exception 'الطلب غير موجود.';
  end if;
  if v_old = p_status then
    return 'الحالة لم تتغير.';
  end if;

  v_valid := case v_old
    when 'awaiting_confirmation' then p_status in ('confirmed','cancelled')
    when 'confirmed' then p_status in ('preparing','cancelled')
    when 'preparing' then p_status in ('shipped','cancelled')
    when 'shipped' then p_status = 'delivered'
    else false
  end;

  if not v_valid then
    raise exception 'لا يمكن نقل الطلب من % إلى %. استخدم مسار الإرجاع بعد التسليم.',v_old,p_status;
  end if;

  update public.orders
  set status=p_status,updated_at=now()
  where id=p_order_id;

  insert into public.audit_log(actor_user_id,workspace_id,action,target_type,target_id,details)
  values (
    auth.uid(),
    v_store,
    'admin.order_status_changed',
    'order',
    p_order_id,
    jsonb_build_object('from',v_old,'to',p_status)
  );

  -- order status triggers already write the status history and customer notification.
  return 'حُدّثت حالة الطلب إلى ' || p_status;
end;
$function$


-- public.zy_admin_set_product_featured(p_product_id uuid, p_featured boolean)
CREATE OR REPLACE FUNCTION public.zy_admin_set_product_featured(p_product_id uuid, p_featured boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then raise exception 'لا تملك صلاحية لوحة المدير.'; end if;
  if not private.has_platform_permission('products.moderate') then
    raise exception 'هذه العملية تحتاج صلاحية: الإشراف على المنتجات.';
  end if;
  update public.products set is_featured = p_featured, updated_at = now() where id = p_product_id;
  if not found then raise exception 'المنتج غير موجود.'; end if;
  return case when p_featured then 'تم تمييز المنتج' else 'أُلغي تمييز المنتج' end;
end;
$function$


-- public.zy_admin_set_store_status(p_workspace_id uuid, p_status text)
CREATE OR REPLACE FUNCTION public.zy_admin_set_store_status(p_workspace_id uuid, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then raise exception 'لا تملك صلاحية لوحة المدير.'; end if;
  if not private.has_platform_permission('platform.merchants.approve') then
    raise exception 'هذه العملية تحتاج صلاحية: اعتماد التجار والمتاجر.';
  end if;
  if p_status not in ('active','pending','suspended','closed') then
    raise exception 'حالة متجر غير صالحة: %', p_status;
  end if;
  update public.workspaces set status = p_status, updated_at = now() where id = p_workspace_id;
  if not found then raise exception 'المتجر غير موجود.'; end if;
  return 'تم تحديث حالة المتجر إلى ' || p_status;
end;
$function$


-- public.zy_admin_set_user_status(p_user_id uuid, p_status text)
CREATE OR REPLACE FUNCTION public.zy_admin_set_user_status(p_user_id uuid, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_role text;
begin
  if not public.zy_admin_ok()
     or not private.has_platform_permission('platform.users.manage') then
    raise exception 'هذه العملية تحتاج صلاحية: إدارة مستخدمي المنصة.';
  end if;

  if p_status not in ('active','suspended','pending') then
    raise exception 'حالة حساب غير صالحة: %', p_status;
  end if;

  select p.role into v_role
    from public.profiles p
   where p.id = p_user_id
   for update;

  if not found then
    raise exception 'المستخدم غير موجود.';
  end if;

  if exists (select 1 from private.developer_accounts d where d.user_id = p_user_id) then
    raise exception 'لا يمكن تغيير حالة حساب مطوّر من لوحة المستخدمين.';
  end if;

  if v_role in ('system_admin','admin') and not private.is_developer() then
    raise exception 'تغيير حالة مدير منصة يتطلب المطوّر.';
  end if;

  update public.profiles
     set account_status = p_status,
         updated_at = now()
   where id = p_user_id;

  return 'تم تحديث حالة الحساب إلى ' || p_status;
end;
$function$


-- public.zy_admin_shipping_zones()
CREATE OR REPLACE FUNCTION public.zy_admin_shipping_zones()
 RETURNS TABLE(zone_id uuid, store_id uuid, store_name text, city text, district text, fee_yer bigint, days_min integer, days_max integer, is_active boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_platform_admin() then
    raise exception 'platform admin required' using errcode = '42501';
  end if;
  return query
    select z.id, z.workspace_id, coalesce(w.name, ''), z.city, coalesce(z.district, ''),
           z.fee_yer, coalesce(z.days_min, 0)::integer, coalesce(z.days_max, 0)::integer, z.is_active
    from public.shipping_zones z
    left join public.workspaces w on w.id = z.workspace_id
    order by w.name, z.city, z.district
    limit 1000;
end;
$function$


-- public.zy_admin_stats(p_days integer)
CREATE OR REPLACE FUNCTION public.zy_admin_stats(p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_since timestamptz := now() - make_interval(days => greatest(coalesce(p_days,30),1));
begin
  if not public.zy_admin_ok() then
    raise exception 'لا تملك صلاحية لوحة المدير.';
  end if;
  if not (
    private.has_platform_permission('orders.view_all')
    or private.has_platform_permission('platform.orders.manage')
    or private.has_platform_permission('platform.commissions.view')
  ) then
    raise exception 'إحصاءات المبيعات والإيرادات تتطلب صلاحية عرض الطلبات أو العمولات.';
  end if;

  return jsonb_build_object(
    'orders_total',   (select count(*) from public.orders),
    'orders_period',  (select count(*) from public.orders where created_at >= v_since),
    'orders_open',    (select count(*) from public.orders where status not in ('delivered','cancelled')),
    'revenue_total',  (select coalesce(sum(total_yer),0) from public.orders where status <> 'cancelled'),
    'revenue_period', (select coalesce(sum(total_yer),0) from public.orders where status <> 'cancelled' and created_at >= v_since),
    'products_total', (select count(*) from public.products),
    'products_public',(select count(*) from public.products where is_published),
    'products_low',   (select count(*) from public.products where stock_quantity <= 3),
    'stores_total',   (select count(*) from public.workspaces where workspace_type='store'),
    'stores_active',  (select count(*) from public.workspaces where workspace_type='store' and status='active'),
    'stores_pending', (select count(*) from public.workspaces where workspace_type='store' and status='pending'),
    'users_total',    (select count(*) from public.profiles),
    'users_pending',  (select count(*) from public.profiles where account_status='pending'),
    'reports_open',   (select count(*) from public.support_tickets where status in ('open','in_progress'))
  );
end;
$function$


-- public.zy_admin_stores()
CREATE OR REPLACE FUNCTION public.zy_admin_stores()
 RETURNS TABLE(id uuid, name text, status text, owner_email text, products_count bigint, orders_count bigint, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then
    raise exception 'لا تملك صلاحية لوحة المدير.';
  end if;
  if not (
    private.has_platform_permission('stores.view_all')
    or private.has_platform_permission('platform.merchants.approve')
  ) then
    raise exception 'هذه اللوحة تتطلب صلاحية عرض كل المتاجر أو اعتماد التجار.';
  end if;

  return query
    select w.id, w.name::text, w.status::text,
           coalesce(p.email,'')::text,
           (select count(*) from public.products pr where pr.store_id = w.id),
           (select count(*) from public.orders o where o.store_id = w.id),
           w.created_at
      from public.workspaces w
      left join public.profiles p on p.id = w.owner_user_id
     where w.workspace_type = 'store'
     order by w.created_at desc
     limit 200;
end;
$function$


-- public.zy_admin_update_user(p_user_id uuid, p_display_name text, p_role text, p_account_type text, p_account_status text, p_phone text)
CREATE OR REPLACE FUNCTION public.zy_admin_update_user(p_user_id uuid, p_display_name text DEFAULT NULL::text, p_role text DEFAULT NULL::text, p_account_type text DEFAULT NULL::text, p_account_status text DEFAULT NULL::text, p_phone text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_name text;
  v_current_role text;
  v_current_status text;
  v_current_type text;
  v_is_developer boolean := false;
begin
  if not public.zy_admin_ok()
     or not private.has_platform_permission('platform.users.manage') then
    raise exception 'هذه العملية تحتاج صلاحية: إدارة مستخدمي المنصة.';
  end if;

  select p.role,p.account_status,p.account_type
    into v_current_role,v_current_status,v_current_type
    from public.profiles p
   where p.id = p_user_id
   for update;

  if not found then
    raise exception 'المستخدم غير موجود.';
  end if;

  select exists(
    select 1 from private.developer_accounts d where d.user_id=p_user_id
  ) into v_is_developer;

  -- Developer identity and access are not changed through the regular user-management screen.
  if v_is_developer then
    if p_role is not null
       or p_account_status is not null
       or p_account_type is not null then
      raise exception 'حساب المطوّر محمي من تغيير الدور أو الحالة أو نوع الحساب.';
    end if;
  end if;

  -- Only the developer may alter platform administrator lifecycle fields.
  if v_current_role in ('system_admin','admin') and not private.is_developer() then
    if p_role is not null and p_role is distinct from v_current_role then
      raise exception 'تغيير رتبة مدير منصة من صلاحية المطوّر فقط.';
    end if;
    if p_account_status is not null and p_account_status is distinct from v_current_status then
      raise exception 'تغيير حالة مدير منصة من صلاحية المطوّر فقط.';
    end if;
    if p_account_type is not null and p_account_type is distinct from v_current_type then
      raise exception 'تغيير نوع حساب مدير منصة من صلاحية المطوّر فقط.';
    end if;
  end if;

  if p_role in ('system_admin','admin','developer') and not private.is_developer() then
    raise exception 'ترقية الحسابات إلى إدارة المنصة من صلاحية مطوّر النظام فقط.';
  end if;

  if p_role is not null and p_role not in
     ('customer','merchant','sales_manager','sales_employee','marketing_manager','marketing_employee','system_admin','admin') then
    raise exception 'دور غير صالح: %', p_role;
  end if;
  if p_account_status is not null and p_account_status not in
     ('active','pending','suspended','rejected') then
    raise exception 'حالة حساب غير صالحة: %', p_account_status;
  end if;
  if p_account_type is not null and p_account_type not in
     ('individual','company','shop','merchant','platform','sales_manager','sales_employee','marketing_manager','marketing_employee') then
    raise exception 'نوع حساب غير صالح: %', p_account_type;
  end if;
  if p_phone is not null and p_phone <> '' and p_phone !~ '^[0-9+() -]{7,25}$' then
    raise exception 'رقم الهاتف غير صالح.';
  end if;

  update public.profiles
     set display_name = coalesce(nullif(btrim(p_display_name), ''), display_name),
         role = coalesce(p_role, role),
         account_type = coalesce(p_account_type, account_type),
         account_status = coalesce(p_account_status, account_status),
         phone = coalesce(nullif(btrim(p_phone), ''), phone),
         updated_at = now()
   where id = p_user_id
  returning display_name into v_name;

  return 'تم تحديث الحساب: ' || coalesce(v_name, '');
end;
$function$


-- public.zy_admin_users(p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_admin_users(p_limit integer DEFAULT 200)
 RETURNS TABLE(user_id uuid, email text, display_name text, role text, account_status text, account_type text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok() then
    raise exception 'لا تملك صلاحية لوحة المدير.';
  end if;
  if not private.has_platform_permission('platform.users.manage') then
    raise exception 'هذه اللوحة تتطلب صلاحية إدارة مستخدمي المنصة.';
  end if;

  return query
    select p.id, coalesce(p.email,'')::text, coalesce(p.display_name,'')::text,
           coalesce(p.role,'customer')::text, coalesce(p.account_status,'active')::text,
           coalesce(p.account_type,'individual')::text, p.created_at
      from public.profiles p
     order by p.created_at desc
     limit least(greatest(coalesce(p_limit,200),1),500);
end;
$function$


-- public.zy_am_i_developer()
CREATE OR REPLACE FUNCTION public.zy_am_i_developer()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select private.is_developer();
$function$


-- public.zy_app_crashes(p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_app_crashes(p_limit integer DEFAULT 20)
 RETURNS SETOF app_crash_reports
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not public.zy_admin_ok()
     or not private.has_platform_permission('platform.audit.view') then
    raise exception 'عرض تقارير أعطال التطبيق يتطلب صلاحية عرض سجل التدقيق.';
  end if;

  return query
    select *
      from public.app_crash_reports
     order by created_at desc
     limit greatest(1, least(coalesce(p_limit,20),200));
end;
$function$


-- public.zy_assistant_reply(p_message text)
CREATE OR REPLACE FUNCTION public.zy_assistant_reply(p_message text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_msg text;
  v_raw text := coalesce(p_message, '');
  v_type text;
  v_gender text;
  v_color text;
  v_size text;
  v_max bigint;
  v_min bigint;
  v_sort text;
  v_kw text;
  v_noun text;
  v_noun_label text;
  v_products jsonb;
  v_count integer := 0;
  v_attempt integer := 0;
  v_reply text;
  v_min_price bigint;
  v_chips jsonb := '[]'::jsonb;
  v_note text := '';
begin
  if length(btrim(v_raw)) = 0 then
    return jsonb_build_object(
      'reply', 'اكتب ما تبحث عنه: نوع القطعة، لونها، مقاسك، أو ميزانيتك.',
      'intent', 'help',
      'products', '[]'::jsonb,
      'chips', jsonb_build_array('فستان سهرة تحت 30,000', 'أحذية مقاس 41', 'شنطة سوداء')
    );
  end if;

  -- توحيد الأرقام والحروف
  v_msg := lower(btrim(translate(v_raw, '٠١٢٣٤٥٦٧٨٩', '0123456789')));

  -- تحية؟
  if v_msg ~ '(مرحبا|السلام|اهلا|أهلا|هلا|صباح|مساء)' and length(v_msg) < 25 then
    return jsonb_build_object(
      'reply', 'أهلًا بك في سوق ستايل 🌿 ابحث بالعربية: «عباية سوداء مقاس M تحت 25 ألف» أو اسألني عن مقاسك.',
      'intent', 'greeting',
      'products', '[]'::jsonb,
      'chips', jsonb_build_array('عباية سوداء', 'فستان مناسبات', 'أحذية رجالية')
    );
  end if;

  -- سؤال مقاس؟
  if v_msg ~ '(مقاسي|مقاس مناسب|اي مقاس|أي مقاس|كيف اعرف|كيف أعرف)' then
    return jsonb_build_object(
      'reply', 'لاختيار المقاس: افتح صفحة المنتج واطّلع على «جدول المقاسات» بالسنتيمتر. إن كنت بين مقاسين اختر الأكبر للقصّات الضيقة، واذكر طولك ووزنك هنا وسأرشّح لك مقاسًا.',
      'intent', 'size_help',
      'products', '[]'::jsonb,
      'chips', jsonb_build_array('جدول مقاسات العبايات', 'أحذية مقاس 40', 'ملابس أطفال')
    );
  end if;

  -- النوع
  if v_msg ~ '(حذاء|أحذية|سنيكرز|كعب|صندل|شبشب|جزم)' then
    v_type := 'shoes'; v_kw := 'حذاء';
  elsif v_msg ~ '(حقيبة|حقائب|شنطة|شنط|جزدان|محفظة)' then
    v_type := 'bags'; v_kw := 'حقيبة';
  elsif v_msg ~ '(ساعة|نظارة|حزام|اكسسوار|إكسسوار|طقم اكسسوار)' then
    v_type := 'accessories'; v_kw := 'اكسسوار';
  elsif v_msg ~ '(فستان|عباية|قمیص|قميص|بنطال|بنطلون|تيشيرت|جاكيت|تنورة|بلوزة|جلابية|ملابس|طقم)' then
    v_type := 'clothing';
  end if;

  -- اسم القطعة (للدقة داخل القسم نفسه)
  v_noun := case
    when v_msg ~ '(عباية|عبايات)' then 'عباي'
    when v_msg ~ '(فستان|فساتين)' then 'فستان'
    when v_msg ~ '(تنورة|جيبة)' then 'تنور'
    when v_msg ~ '(بلوزة|قميص نسائي)' then 'بلوز'
    when v_msg ~ '(تيشيرت|تي شيرت)' then 'تيشيرت'
    when v_msg ~ '(قميص)' then 'قميص'
    when v_msg ~ '(بنطال|بنطلون|جينز)' then 'بنطال'
    when v_msg ~ '(جاكيت|معطف)' then 'جاكيت'
    when v_msg ~ '(جلابية|جلابيه)' then 'جلابي'
    when v_msg ~ '(بجامة|بيجامة)' then 'بجام'
    when v_msg ~ '(حذاء|سنيكرز|كعب|صندل)' then 'حذا'
    when v_msg ~ '(حقيبة|شنطة|شنط)' then 'حقيب'
    when v_msg ~ '(ساعة)' then 'ساعة'
    when v_msg ~ '(نظارة)' then 'نظار'
    when v_msg ~ '(حزام)' then 'حزام'
    else null end;

  v_noun_label := case
    when v_noun = 'عباي' then 'عبايات'
    when v_noun = 'فستان' then 'فساتين'
    when v_noun = 'تنور' then 'تنانير'
    when v_noun = 'بلوز' then 'بلوزات'
    when v_noun = 'تيشيرت' then 'تيشيرتات'
    when v_noun = 'قميص' then 'قمصان'
    when v_noun = 'بنطال' then 'بناطيل'
    when v_noun = 'جاكيت' then 'جاكيتات'
    when v_noun = 'جلابي' then 'جلاليب'
    when v_noun = 'بجام' then 'بجامات'
    when v_noun = 'حذا' then 'أحذية'
    when v_noun = 'حقيب' then 'حقائب'
    when v_noun = 'ساعة' then 'ساعات'
    when v_noun = 'نظار' then 'نظارات'
    when v_noun = 'حزام' then 'أحزمة'
    else null end;

  -- الجنس
  if v_msg ~ '(نساء|نسائي|نسائيه|نسائية|بنات|حريمي|فستان|عباية|بلوزة|تنورة)' then
    v_gender := 'women';
  elsif v_msg ~ '(رجال|رجالي|رجالية|شبابي|شباب)' then
    v_gender := 'men';
  elsif v_msg ~ '(أطفال|اطفال|طفل|طفلة|ولادي|بناتي صغار)' then
    v_gender := 'kids';
  end if;

  -- اللون
  v_color := case
    when v_msg ~ '(أسود|اسود|سوداء|black)' then 'أسود'
    when v_msg ~ '(أبيض|ابيض|بيضاء|white)' then 'أبيض'
    when v_msg ~ '(أحمر|احمر|حمراء|red)' then 'أحمر'
    when v_msg ~ '(أزرق|ازرق|زرقاء|blue)' then 'أزرق'
    when v_msg ~ '(أخضر|اخضر|خضراء|green)' then 'أخضر'
    when v_msg ~ '(وردي|زهري|بينك|pink)' then 'وردي'
    when v_msg ~ '(بيج|كريمي|نود|beige)' then 'بيج'
    when v_msg ~ '(بني|بنية|brown)' then 'بني'
    when v_msg ~ '(رمادي|فضي|gray)' then 'رمادي'
    when v_msg ~ '(كحلي|نيلي|navy)' then 'كحلي'
    when v_msg ~ '(ذهبي|ذهبية|gold)' then 'ذهبي'
    else null end;

  -- المقاس
  v_size := (select m[1] from regexp_matches(upper(v_msg), '\m(XXL|XL|XS|S|M|L)\M') as m limit 1);
  if v_size is null then
    v_size := (select m[1] from regexp_matches(v_msg, '\m(3[6-9]|4[0-5])\M') as m limit 1);
  end if;

  -- الميزانية
  v_max := (select m[1]::bigint from regexp_matches(replace(v_msg, ',', ''), '([0-9]{3,6})') as m limit 1);
  if v_max is not null and v_max < 500 then v_max := null; end if;
  if v_max is not null and v_msg ~ '(أكثر من|اكثر من|فوق)' then
    v_min := v_max; v_max := null;
  end if;

  -- الترتيب
  if v_msg ~ '(أرخص|ارخص|رخيص|اقتصادي)' then
    v_sort := 'price';
  elsif v_msg ~ '(أفضل|افضل|الأكثر|الاكثر|مبيع|مشهور)' then
    v_sort := 'popular';
  end if;

  -- بحث تدريجي: مع كل الفلاتر ثم تخفيفها
  while v_attempt < 3 loop
    select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb), count(*)
      into v_products, v_count
    from (
      select p.id,
             p.name_ar,
             p.price_yer,
             p.compare_at_price_yer,
             p.average_rating,
             coalesce(p.images[1], '') as image_url,
             coalesce(w.name, '') as store_name,
             p.product_type,
             p.gender
      from public.products p
      left join public.workspaces w on w.id = p.store_id
      where p.is_published and w.status = 'active' and w.workspace_type = 'store'
        and (v_attempt >= 2 or v_noun is null or p.name_ar ilike '%' || v_noun || '%')
        and (v_attempt >= 2 or v_type is null or p.product_type = v_type)
        and (v_attempt >= 2 or v_gender is null or p.gender = v_gender)
        and (v_attempt >= 1 or v_color is null or p.colors ilike '%' || v_color || '%')
        and (v_attempt >= 1 or v_size is null or p.sizes ~* ('(^|,)' || v_size || '(,|$)'))
        and (v_attempt >= 1 or v_max is null or p.price_yer <= v_max)
        and (v_attempt >= 1 or v_min is null or p.price_yer >= v_min)
      order by
        case when v_sort = 'price' then p.price_yer end asc nulls last,
        case when v_sort = 'popular' then p.sales_count end desc nulls last,
        p.is_featured desc,
        p.average_rating desc nulls last,
        p.created_at desc
      limit 4
    ) t;

    exit when v_count > 0;
    v_attempt := v_attempt + 1;
  end loop;

  select min(p.price_yer) into v_min_price from public.products p join public.workspaces w on w.id = p.store_id where p.is_published and w.status = 'active' and w.workspace_type = 'store';

  if v_count = 0 then
    v_reply := 'لم أجد قطعة مطابقة الآن. جرّب ميزانية أعلى قليلًا أو اذكر النوع فقط (فستان، حذاء، شنطة).';
  elsif v_attempt > 0 then
    v_reply := 'لم أجد مطابقة تمامًا لطلبك، لكن هذه أقرب ' || v_count || ' قطعة' ||
               case when v_noun_label is not null then ' من ' || v_noun_label else '' end ||
               '. السعر يبدأ من ' || to_char((v_products->0->>'price_yer')::bigint, 'FM999G999') || ' ر.ي.' ||
               ' يمكنك تعديل الميزانية أو المقاس لأدق نتيجة.';
  else
    v_reply := 'وجدت لك ' || v_count || ' قطعة';
    if v_noun_label is not null then
      v_reply := v_reply || ' (' || v_noun_label || ')';
    elsif v_type is not null then
      v_reply := v_reply || ' من قسم ' ||
        case v_type when 'clothing' then 'الملابس' when 'shoes' then 'الأحذية'
                    when 'bags' then 'الحقائب' else 'الإكسسوارات' end;
    end if;
    if v_color is not null then v_reply := v_reply || ' باللون ' || v_color; end if;
    if v_size is not null then v_reply := v_reply || ' مقاس ' || v_size; end if;
    if v_max is not null then v_reply := v_reply || ' تحت ' || to_char(v_max, 'FM999G999') || ' ر.ي'; end if;
    if v_min is not null then v_reply := v_reply || ' فوق ' || to_char(v_min, 'FM999G999') || ' ر.ي'; end if;
    v_reply := v_reply || '. السعر يبدأ من ' || to_char((v_products->0->>'price_yer')::bigint, 'FM999G999') ||
               ' ر.ي، والدفع عند الاستلام مع شحن حسب مدينتك.';
  end if;

  v_chips := jsonb_build_array(
    case when v_type is distinct from 'shoes' then 'أحذية مقاس 41' else 'ملابس نسائية' end,
    case when v_type is distinct from 'bags' then 'شنطة سوداء' else 'فستان مناسبات' end,
    'الأكثر مبيعًا'
  );

  return jsonb_build_object(
    'reply', v_reply,
    'intent', 'search',
    'products', v_products,
    'chips', v_chips,
    'filters', jsonb_build_object(
      'type', v_type, 'gender', v_gender, 'color', v_color,
      'size', v_size, 'max', v_max, 'min', v_min, 'sort', v_sort, 'noun', v_noun
    )
  );
end;
$function$


-- public.zy_bootstrap_admin(p_email text, p_role text)
CREATE OR REPLACE FUNCTION public.zy_bootstrap_admin(p_email text, p_role text DEFAULT 'developer'::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_email text := lower(btrim(p_email));
  v_uid   uuid;
  v_role  text := p_role;
begin
  if v_role = 'admin' then
    v_role := 'system_admin';
  end if;

  if v_role not in ('developer','system_admin','merchant','customer') then
    raise exception 'دور غير مدعوم: %', p_role;
  end if;

  select u.id into v_uid from auth.users u where lower(u.email) = v_email;

  if v_uid is null then
    return 'لا يوجد مستخدم بهذا البريد: ' || v_email || ' — سجّل أولًا ثم أعد التنفيذ.';
  end if;

  update public.profiles
     set role = v_role, account_status = 'active', is_verified = true, updated_at = now()
   where id = v_uid;

  if not found then
    insert into public.profiles (id, email, display_name, role, account_status, account_type, is_verified)
    values (v_uid, v_email, '', v_role, 'active', 'individual', true);
  end if;

  begin
    insert into public.audit_log (actor_user_id, action, target_type, target_id, details)
    values (v_uid, 'account.role_granted', 'account', v_uid,
            jsonb_build_object('role', v_role, 'source', 'zy_bootstrap_admin'));
  exception when others then null;
  end;

  return 'تم تعيين ' || v_email || ' بدور ' || v_role || '.';
end;
$function$


-- public.zy_can_manage_team(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_can_manage_team(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select private.is_platform_admin()
      or exists (
        select 1 from public.workspaces w
        where w.id = p_workspace_id and w.owner_user_id = (select auth.uid())
      )
      or exists (
        select 1
        from public.workspace_members m
        join public.workspace_member_permissions mp
          on mp.membership_id = m.id and mp.permission_code = 'team.manage' and mp.allowed
        where m.workspace_id = p_workspace_id
          and m.user_id = (select auth.uid())
          and m.status = 'active'
      )
      or exists (
        select 1 from public.workspace_members m
        where m.workspace_id = p_workspace_id
          and m.user_id = (select auth.uid())
          and m.status = 'active'
          and m.member_role in ('owner','manager')
      );
$function$


-- public.zy_can_review(p_product_id uuid)
CREATE OR REPLACE FUNCTION public.zy_can_review(p_product_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select exists (
    select 1
    from public.orders o
    join public.order_items oi on oi.order_id = o.id
    where o.user_id = (select auth.uid())
      and oi.product_id = p_product_id
      and o.status in ('confirmed','preparing','shipped','delivered')
  );
$function$


-- public.zy_cancel_subscription()
CREATE OR REPLACE FUNCTION public.zy_cancel_subscription()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_user uuid := auth.uid();
begin
  perform private.assert_registered_user();
    if v_user is null then
        raise exception 'سجّل الدخول لإلغاء الاشتراك.';
    end if;

    update public.account_subscriptions s
    set status = 'cancelled', cancelled_at = now()
    where s.user_id = v_user and s.status in ('trialing', 'active');

    return found;
end;
$function$


-- public.zy_category_counts()
CREATE OR REPLACE FUNCTION public.zy_category_counts()
 RETURNS TABLE(category_id uuid, product_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select p.category_id, count(*)::bigint
  from public.products p
  where p.is_published and p.category_id is not null
  group by p.category_id;
$function$


-- public.zy_create_product(p_store_id uuid, p_name_ar text, p_price_yer bigint, p_stock_quantity integer, p_category_id uuid, p_description_ar text, p_images text[], p_brand text)
CREATE OR REPLACE FUNCTION public.zy_create_product(p_store_id uuid, p_name_ar text, p_price_yer bigint, p_stock_quantity integer DEFAULT 0, p_category_id uuid DEFAULT NULL::uuid, p_description_ar text DEFAULT NULL::text, p_images text[] DEFAULT NULL::text[], p_brand text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_id uuid; v_cat uuid; v_slug text;
begin
  if p_store_id is null then raise exception 'المتجر مطلوب.'; end if;
  if not private.can_manage_product(p_store_id) then
    raise exception 'لا تملك صلاحية إضافة منتجات لهذا المتجر.';
  end if;
  if p_name_ar is null or length(btrim(p_name_ar)) < 3 then
    raise exception 'اسم المنتج قصير جدًا.';
  end if;
  if p_price_yer is null or p_price_yer <= 0 then
    raise exception 'السعر يجب أن يكون أكبر من صفر.';
  end if;
  if coalesce(p_stock_quantity, 0) < 0 then
    raise exception 'المخزون لا يكون سالبًا.';
  end if;

  v_cat := p_category_id;
  if v_cat is null then
    select id into v_cat from public.categories
    where is_active and parent_id is not null order by sort_order limit 1;
  end if;
  if v_cat is null then raise exception 'لا توجد أقسام صالحة. أنشئ قسمًا أولًا.'; end if;

  v_slug := 'p-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);

  insert into public.products(
    store_id, category_id, slug, name_ar, description_ar,
    price_yer, images, stock_quantity, is_published, is_featured
  ) values (
    p_store_id, v_cat, v_slug, btrim(p_name_ar), coalesce(p_description_ar, ''),
    p_price_yer, coalesce(p_images, '{}'::text[]), coalesce(p_stock_quantity, 0), true, false
  ) returning id into v_id;

  if p_brand is not null and btrim(p_brand) <> '' then
    update public.products set brand = btrim(p_brand) where id = v_id;
  end if;

  return v_id;
end $function$


-- public.zy_delete_product(p_product_id uuid)
CREATE OR REPLACE FUNCTION public.zy_delete_product(p_product_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_store uuid; v_stock integer; v_archived timestamptz;
begin
  select store_id, stock_quantity, archived_at into v_store, v_stock, v_archived
    from public.products where id = p_product_id;
  if v_store is null then raise exception 'المنتج غير موجود.'; end if;
  if not private.can_manage_product(v_store) then
    raise exception 'لا تملك صلاحية حذف هذا المنتج.';
  end if;
  if v_archived is not null then return 'المنتج مخفي بالفعل.'; end if;

  update public.products
     set is_published   = false,
         archived_stock = v_stock,
         archived_at    = now(),
         stock_quantity = 0,
         updated_at     = now()
   where id = p_product_id;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (auth.uid(), v_store, 'product.archived', 'product', p_product_id,
          jsonb_build_object('stock_before', v_stock));

  return 'أُخفي المنتج من المتجر.';
end $function$


-- public.zy_delete_shipping_zone(p_zone_id uuid)
CREATE OR REPLACE FUNCTION public.zy_delete_shipping_zone(p_zone_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_store uuid;
begin
  select workspace_id into v_store from public.shipping_zones where id = p_zone_id;
  if v_store is null then return false; end if;
  if not (private.is_platform_admin() or private.has_workspace_permission(v_store, 'orders.manage')) then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  delete from public.shipping_zones where id = p_zone_id;
  return true;
end;
$function$


-- public.zy_featured_stores(p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_featured_stores(p_limit integer DEFAULT 8)
 RETURNS TABLE(id uuid, name text, product_count integer, min_price bigint, city text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select w.id,
         w.name::text,
         count(p.id)::integer,
         min(coalesce(p.price_yer, 0))::bigint,
         coalesce((select a.city from public.addresses a where a.user_id = w.owner_user_id limit 1), '')
  from public.workspaces w
  join public.products p on p.store_id = w.id and p.is_published
  where w.status = 'active' and w.workspace_type = 'store'
  group by w.id, w.name, w.owner_user_id
  having count(p.id) > 0
  order by count(p.id) desc, w.name
  limit greatest(1, least(coalesce(p_limit, 8), 30));
$function$


-- public.zy_list_active_stores()
CREATE OR REPLACE FUNCTION public.zy_list_active_stores()
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select w.id, w.name::text from public.workspaces w
  where w.status = 'active' and w.workspace_type = 'store'
  order by w.name limit 200;
$function$


-- public.zy_list_branch_inventory(p_branch_id uuid)
CREATE OR REPLACE FUNCTION public.zy_list_branch_inventory(p_branch_id uuid)
 RETURNS TABLE(product_id uuid, product_name text, variant_id uuid, variant_label text, quantity integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_workspace_id uuid;
begin
  select b.workspace_id into v_workspace_id
  from public.store_branches b
  where b.id = p_branch_id and b.is_active;
  if auth.uid() is null or v_workspace_id is null or (
    not private.is_platform_admin()
    and not private.has_workspace_permission(v_workspace_id, 'inventory.view')
    and not private.has_workspace_permission(v_workspace_id, 'inventory.manage')
  ) then
    raise exception 'inventory view permission required' using errcode = '42501';
  end if;

  return query
  select i.product_id,
         p.name_ar::text,
         i.variant_id,
         coalesce(concat_ws(' / ', nullif(v.size_label, ''), nullif(v.color_label, '')), '')::text,
         i.quantity
  from public.store_branch_inventory i
  join public.products p on p.id = i.product_id
  left join public.product_variants v on v.id = i.variant_id
  where i.branch_id = p_branch_id
  order by p.name_ar, v.size_label, v.color_label;
end;
$function$


-- public.zy_list_platform_users()
CREATE OR REPLACE FUNCTION public.zy_list_platform_users()
 RETURNS TABLE(id uuid, email text, display_name text, role text, account_status text, is_verified boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
                                                                                                                                              declare
                                                                                                                                                v_uid uuid := auth.uid();
                                                                                                                                                begin
                                                                                                                                                  if v_uid is null or not exists (
                                                                                                                                                      select 1
                                                                                                                                                          from private.developer_accounts d
                                                                                                                                                              where d.user_id = v_uid
                                                                                                                                                                ) then
                                                                                                                                                                    raise exception 'لا تملك صلاحية إدارة حسابات المنصة.';
                                                                                                                                                                      end if;

                                                                                                                                                                        return query
                                                                                                                                                                            select p.id,
                                                                                                                                                                                       coalesce(p.email, ''),
                                                                                                                                                                                                  coalesce(p.display_name, ''),
                                                                                                                                                                                                             coalesce(p.role, 'customer'),
                                                                                                                                                                                                                        coalesce(p.account_status, 'active'),
                                                                                                                                                                                                                                   coalesce(p.is_verified, false)
                                                                                                                                                                                                                                       from public.profiles p
                                                                                                                                                                                                                                           order by p.created_at desc
                                                                                                                                                                                                                                               limit 200;
                                                                                                                                                                                                                                               end;
                                                                                                                                                                                                                                               $function$


-- public.zy_list_store_branches(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_list_store_branches(p_workspace_id uuid)
 RETURNS TABLE(id uuid, name text, address text, city text, phone text, is_primary boolean, is_active boolean, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if auth.uid() is null or (
    not private.is_platform_admin()
    and not private.has_workspace_permission(p_workspace_id, 'inventory.view')
    and not private.has_workspace_permission(p_workspace_id, 'inventory.manage')
    and not private.has_workspace_permission(p_workspace_id, 'orders.manage')
  ) then
    raise exception 'branch access permission required' using errcode = '42501';
  end if;

  return query
  select b.id, b.name, b.address, b.city, b.phone, b.is_primary, b.is_active, b.created_at
  from public.store_branches b
  where b.workspace_id = p_workspace_id
  order by b.is_primary desc, b.name;
end;
$function$


-- public.zy_list_subscription_plans()
CREATE OR REPLACE FUNCTION public.zy_list_subscription_plans()
 RETURNS TABLE(code text, name_ar text, description_ar text, price_yer bigint, interval_days integer, trial_days integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
    select p.code, p.name_ar, p.description_ar, p.price_yer, p.interval_days, p.trial_days
    from public.subscription_plans p
    where p.is_active
    order by p.sort_order, p.price_yer;
$function$


-- public.zy_mark_notifications_read()
CREATE OR REPLACE FUNCTION public.zy_mark_notifications_read()
 RETURNS integer
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  with upd as (
    update public.notifications set is_read = true
    where user_id = (select auth.uid()) and is_read = false
    returning 1
  ) select count(*)::int from upd;
$function$


-- public.zy_my_manageable_stores()
CREATE OR REPLACE FUNCTION public.zy_my_manageable_stores()
 RETURNS TABLE(id uuid, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select w.id, w.name::text
  from public.workspaces w
  where w.workspace_type = 'store'
    and (w.owner_user_id = (select auth.uid()) or private.is_platform_admin())
  order by w.name;
$function$


-- public.zy_my_notifications(p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_my_notifications(p_limit integer DEFAULT 60)
 RETURNS TABLE(id uuid, type text, title text, body text, target_type text, target_id uuid, is_read boolean, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select n.id, coalesce(n.type,'')::text,
         coalesce(nullif(n.title_ar,''), n.title_en, '')::text,
         coalesce(nullif(n.body_ar,''), n.body_en, '')::text,
         n.target_type, n.target_id, n.is_read, n.created_at
  from public.notifications n
  where n.user_id = (select auth.uid())
  order by n.created_at desc
  limit greatest(coalesce(p_limit,60),1);
$function$


-- public.zy_my_payment_proofs(p_order_id uuid)
CREATE OR REPLACE FUNCTION public.zy_my_payment_proofs(p_order_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(proof_id uuid, order_id uuid, amount_yer bigint, method text, reference text, status text, review_note text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if (select auth.uid()) is null then
    return;
  end if;
  return query
  select pp.id, pp.order_id, pp.amount_yer, pp.method, coalesce(pp.reference, ''),
         pp.status, coalesce(pp.review_note, ''), pp.created_at
    from public.payment_proofs pp
   where pp.user_id = (select auth.uid())
     and (p_order_id is null or pp.order_id = p_order_id)
   order by pp.created_at desc
   limit 20;
end;
$function$


-- public.zy_my_platform_permissions()
CREATE OR REPLACE FUNCTION public.zy_my_platform_permissions()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select coalesce(array_agg(pc.code order by pc.code), array[]::text[])
  from public.permission_catalog pc
  where pc.is_active
    and (pc.code like 'platform.%' or pc.code in ('products.moderate','stores.view_all','orders.view_all'))
    and private.has_platform_permission(pc.code);
$function$


-- public.zy_my_returns()
CREATE OR REPLACE FUNCTION public.zy_my_returns()
 RETURNS TABLE(return_id uuid, order_id uuid, order_number text, store_name text, status text, reason text, refund_amount_yer bigint, refund_status text, requested_at timestamp with time zone, customer_note text, review_note text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select r.id, r.order_id, coalesce(o.order_number, ''), coalesce(w.name, ''),
         r.status, coalesce(r.reason, ''), coalesce(r.refund_amount_yer, 0),
         coalesce(r.refund_status, 'pending'), r.requested_at,
         coalesce(r.customer_note, ''), coalesce(r.review_note, '')
  from public.order_returns r
  left join public.orders o on o.id = r.order_id
  left join public.workspaces w on w.id = r.store_id
  where r.user_id = (select auth.uid())
  order by r.requested_at desc
  limit 100;
$function$


-- public.zy_my_subscription()
CREATE OR REPLACE FUNCTION public.zy_my_subscription()
 RETURNS TABLE(plan_code text, plan_name_ar text, status text, started_at timestamp with time zone, trial_ends_at timestamp with time zone, ends_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
    v_user uuid := auth.uid();
begin
    if v_user is null then
        raise exception 'سجّل الدخول لعرض اشتراكك.';
    end if;

    return query
    select s.plan_code, p.name_ar, s.status, s.started_at, s.trial_ends_at, s.ends_at
    from public.account_subscriptions s
    join public.subscription_plans p on p.code = s.plan_code
    where s.user_id = v_user
      and s.status in ('trialing', 'active')
    order by s.created_at desc
    limit 1;
end;
$function$


-- public.zy_owns_store(p_store_id uuid)
CREATE OR REPLACE FUNCTION public.zy_owns_store(p_store_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select exists (
    select 1 from public.workspaces w
    where w.id = p_store_id
      and w.owner_user_id = (select auth.uid())
  ) or private.is_platform_admin();
$function$


-- public.zy_payment_options()
CREATE OR REPLACE FUNCTION public.zy_payment_options()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'methods', coalesce(
      (select value from public.store_settings where key = 'payment_methods'),
      '["cash_on_delivery"]'::jsonb
    ),
    'instructions', coalesce(
      (select value ->> 'instructions' from public.store_settings where key = 'bank_transfer_accounts'),
      ''
    ),
    'accounts', coalesce(
      (select value -> 'accounts' from public.store_settings where key = 'bank_transfer_accounts'),
      '[]'::jsonb
    ),
    'free_shipping_threshold_yer', coalesce(
      (select (value #>> '{}')::bigint from public.store_settings where key = 'free_shipping_threshold_yer'),
      0
    ),
    'contact', coalesce(
      (select value from public.store_settings where key = 'store_contact'),
      '{}'::jsonb
    )
  );
$function$


-- public.zy_pending_account_requests(p_workspace_id uuid)
CREATE OR REPLACE FUNCTION public.zy_pending_account_requests(p_workspace_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, user_id uuid, requested_role text, workspace_id uuid, full_name text, phone text, note text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_platform_user_manager boolean := false;
  v_platform_merchant_approver boolean := false;
  v_can_team boolean := false;
begin
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول أولًا.' using errcode = '42501';
  end if;

  v_platform_user_manager :=
    private.is_platform_admin()
    and private.has_platform_permission('platform.users.manage');

  v_platform_merchant_approver :=
    private.is_platform_admin()
    and private.has_platform_permission('platform.merchants.approve');

  if p_workspace_id is null then
    if not (v_platform_user_manager or v_platform_merchant_approver) then
      raise exception 'عرض طلبات الحسابات العامة يتطلب صلاحية المنصة المناسبة.'
        using errcode = '42501';
    end if;
  else
    v_can_team :=
      not private.is_platform_admin()
      and private.has_workspace_permission(p_workspace_id, 'team.manage');

    if not (v_platform_user_manager or v_can_team) then
      raise exception 'لا تملك صلاحية مراجعة طلبات فريق هذا المتجر.'
        using errcode = '42501';
    end if;
  end if;

  return query
    select ar.id, ar.user_id, ar.requested_role, ar.workspace_id,
           ar.full_name, ar.phone, ar.note, ar.created_at
      from public.account_requests ar
     where ar.status = 'pending'
       and (
         (
           p_workspace_id is null
           and ar.workspace_id is null
           and (
             (ar.requested_role = 'merchant' and v_platform_merchant_approver)
             or
             (ar.requested_role <> 'merchant' and v_platform_user_manager)
           )
         )
         or
         (
           p_workspace_id is not null
           and ar.workspace_id = p_workspace_id
           and (v_platform_user_manager or v_can_team)
         )
       )
     order by ar.created_at desc
     limit 200;
end;
$function$


-- public.zy_permission_catalog()
CREATE OR REPLACE FUNCTION public.zy_permission_catalog()
 RETURNS TABLE(code text, label_ar text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select c.code, coalesce(nullif(c.title_ar,''), c.code)::text
  from public.permission_catalog c
  where c.is_active
  order by c.code;
$function$


-- public.zy_platform_admins()
CREATE OR REPLACE FUNCTION public.zy_platform_admins()
 RETURNS TABLE(user_id uuid, email text, display_name text, role text, account_status text, is_developer boolean, permissions text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
begin
  if not (private.is_developer() or private.has_platform_permission('platform.roles.manage')) then
    raise exception 'هذه القائمة لمطوّر النظام فقط.';
  end if;

  return query
  select p.id,
         p.email,
         coalesce(p.display_name, ''),
         p.role,
         p.account_status,
         private.is_developer_account(p.id),
         coalesce((
           select array_agg(g.permission_code order by g.permission_code)
           from public.platform_permission_grants g
           where g.user_id = p.id and g.allowed
         ), array[]::text[])
  from public.profiles p
  where p.role in ('system_admin','admin','developer')
     or private.is_developer_account(p.id)
  order by private.is_developer_account(p.id) desc, p.email;
end;
$function$


-- public.zy_product_reviews(p_product_id uuid, p_limit integer)
CREATE OR REPLACE FUNCTION public.zy_product_reviews(p_product_id uuid, p_limit integer DEFAULT 20)
 RETURNS TABLE(id uuid, reviewer text, rating integer, review_text text, created_at timestamp with time zone, is_mine boolean, images jsonb, merchant_reply text, verified boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
  select r.id,
         coalesce(
           nullif(split_part(coalesce(p.display_name, ''), ' ', 1), ''),
           'عميل'
         )::text as reviewer,
         r.rating,
         r.review_text,
         r.created_at,
         (r.user_id = (select auth.uid())) as is_mine,
         coalesce(r.images, '[]'::jsonb) as images,
         coalesce(r.merchant_reply, '') as merchant_reply,
         true as verified
  from public.reviews r
  left join public.profiles p on p.id = r.user_id
  where r.product_id = p_product_id
    and r.is_published = true
  order by r.created_at desc
  limit greatest(coalesce(p_limit, 20), 1);
$function$


-- public.zy_promote_admin_by_email(p_email text)
CREATE OR REPLACE FUNCTION public.zy_promote_admin_by_email(p_email text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_id uuid; v_email text;
begin
  if not private.is_developer() then
    raise exception 'ترقية مدراء النظام من صلاحية مطوّر النظام فقط.';
  end if;
  v_email := lower(btrim(coalesce(p_email,'')));
  if v_email = '' then raise exception 'اكتب بريد الحساب.'; end if;
  select p.id into v_id from public.profiles p where lower(p.email) = v_email;
  if v_id is null then
    raise exception 'لا يوجد حساب بهذا البريد. يجب أن يملك صاحبه حسابًا في التطبيق أولًا.';
  end if;
  return public.zy_set_admin_role(v_id, true);
end;
$function$


-- public.zy_refund_return(p_return_id uuid, p_reference text)
CREATE OR REPLACE FUNCTION public.zy_refund_return(p_return_id uuid, p_reference text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_store uuid;
begin
  select store_id into v_store from public.order_returns where id = p_return_id;
  if v_store is null then raise exception 'return request not found'; end if;
  if not (private.is_platform_admin() or private.has_workspace_permission(v_store, 'orders.manage')) then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  return public.record_order_return_refund(p_return_id, coalesce(p_reference, ''));
end;
$function$


-- public.zy_register_account(p_account_type text, p_full_name text, p_phone text)
CREATE OR REPLACE FUNCTION public.zy_register_account(p_account_type text DEFAULT NULL::text, p_full_name text DEFAULT NULL::text, p_phone text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid           uuid := auth.uid();
  v_type          text;
  v_status        text;
  v_role          text;
  v_name          text;
  v_phone         text;
  v_has_approved  boolean := false;
  v_approved_role text;
  v_needs_review  boolean;
begin
  perform private.assert_registered_user();
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول أولًا.';
  end if;

  select coalesce(p.account_type, 'individual'),
         coalesce(p.account_status, 'active'),
         coalesce(p.role, 'customer'),
         coalesce(p.display_name, ''),
         p.phone
    into v_type, v_status, v_role, v_name, v_phone
  from public.profiles p
  where p.id = v_uid;

  if not found then
    v_type := 'individual'; v_status := 'active'; v_role := 'customer'; v_name := ''; v_phone := null;
  end if;

  if p_account_type is not null and p_account_type <> '' then
    if p_account_type in ('individual','company','shop','merchant','sales_manager',
                          'sales_employee','marketing_manager','marketing_employee') then
      v_type := p_account_type;
    end if;
  end if;

  if p_full_name is not null and btrim(p_full_name) <> '' then
    v_name := btrim(p_full_name);
  end if;
  if p_phone is not null and btrim(p_phone) <> '' then
    v_phone := btrim(p_phone);
  end if;

  select true, ar.requested_role
    into v_has_approved, v_approved_role
  from public.account_requests ar
  where ar.user_id = v_uid
    and ar.status  = 'approved'
    and ar.requested_role in ('merchant','sales_manager','sales_employee',
                              'marketing_manager','marketing_employee')
  order by ar.created_at desc
  limit 1;

  v_needs_review := v_type in ('merchant','sales_manager','sales_employee',
                              'marketing_manager','marketing_employee');

  if coalesce(v_has_approved, false) then
    v_status := 'active';
    v_role   := coalesce(v_approved_role, v_role);
  elsif v_status in ('suspended','rejected','deleted') then
    null;
  elsif v_needs_review then
    v_status := 'pending';
    v_role   := 'customer';
  else
    v_status := 'active';
    if v_role not in ('merchant','sales_manager','sales_employee',
                      'marketing_manager','marketing_employee','system_admin','admin','developer') then
      v_role := 'customer';
    end if;
  end if;

  insert into public.profiles (id, email, display_name, role, account_status, account_type, phone)
  values (
    v_uid,
    (select lower(u.email) from auth.users u where u.id = v_uid),
    coalesce(v_name, ''),
    v_role,
    v_status,
    v_type,
    v_phone
  )
  on conflict (id) do update
    set display_name   = case when coalesce(excluded.display_name,'') <> '' then excluded.display_name
                              else profiles.display_name end,
        account_type   = excluded.account_type,
        account_status = excluded.account_status,
        role           = excluded.role,
        phone          = coalesce(excluded.phone, profiles.phone),
        updated_at     = now();

  if v_needs_review and v_status = 'pending' then
    insert into public.account_requests (user_id, requested_role, full_name, phone, note, status)
    select v_uid, v_type, coalesce(v_name,''), v_phone,
           'طلب تلقائي عند التسجيل بنوع الحساب: ' || v_type,
           'pending'
    where not exists (
      select 1 from public.account_requests ar
      where ar.user_id = v_uid and ar.status = 'pending'
    );
  end if;

  begin
    insert into public.audit_log (actor_user_id, action, target_type, target_id, details)
    values (v_uid, 'account.registered', 'account', v_uid,
            jsonb_build_object('account_type', v_type, 'status', v_status));
  exception when others then null;
  end;

  return jsonb_build_object(
    'account_type',   v_type,
    'account_status', v_status,
    'role',           v_role,
    'needs_review',   v_needs_review
  );
end;
$function$


-- public.zy_remove_member(p_membership_id uuid)
CREATE OR REPLACE FUNCTION public.zy_remove_member(p_membership_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_m public.workspace_members%rowtype; v_email text;
begin
  select * into v_m from public.workspace_members where id = p_membership_id;
  if not found then raise exception 'العضوية غير موجودة.'; end if;
  if not public.zy_can_manage_team(v_m.workspace_id) then
    raise exception 'لا تملك صلاحية إدارة فريق هذا المتجر.';
  end if;
  if v_m.member_role = 'owner' then
    raise exception 'لا يمكن إزالة مالك المتجر.';
  end if;
  if v_m.user_id = (select auth.uid()) then
    raise exception 'لا يمكنك إزالة عضويتك بنفسك.';
  end if;

  update public.workspace_members set status = 'removed' where id = p_membership_id;
  delete from public.workspace_member_permissions where membership_id = p_membership_id;

  select p.email into v_email from public.profiles p where p.id = v_m.user_id;
  return 'أُزيل العضو ' || coalesce(v_email, '');
end;
$function$


-- public.zy_reply_review(p_review_id uuid, p_reply text)
CREATE OR REPLACE FUNCTION public.zy_reply_review(p_review_id uuid, p_reply text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_store uuid;
  v_product_id uuid;
  v_product_name text;
  v_reviewer uuid;
  v_reply text := btrim(coalesce(p_reply, ''));
begin
  if v_uid is null then raise exception 'سجّل الدخول أولًا.'; end if;
  if v_reply = '' then raise exception 'اكتب نص الرد.'; end if;
  if length(v_reply) > 1000 then raise exception 'الرد طويل جدًا (الحد ١٠٠٠ حرف).'; end if;

  select pr.store_id, pr.id, pr.name_ar
    into v_store, v_product_id, v_product_name
    from public.reviews r
    join public.products pr on pr.id = r.product_id
   where r.id = p_review_id;
  if v_store is null then raise exception 'التقييم غير موجود.'; end if;

  if not (
    private.is_platform_admin()
    or private.has_workspace_permission(v_store, 'products.manage')
    or private.has_workspace_permission(v_store, 'orders.manage')
  ) then
    raise exception 'لا تملك صلاحية الرد على تقييمات هذا المتجر.';
  end if;

  update public.reviews
     set merchant_reply = v_reply,
         merchant_reply_at = now(),
         merchant_reply_by = v_uid
   where id = p_review_id
   returning user_id into v_reviewer;

  if v_reviewer is not null then
    insert into public.notifications(user_id, type, title_ar, body_ar, target_type, target_id)
    values (
      v_reviewer, 'review', 'ردّ المتجر على تقييمك',
      left(v_reply, 140), 'product', v_product_id
    );
  end if;

  return 'تم نشر الرد.';
end;
$function$


-- public.zy_report_app_event(p_kind text, p_app_version text, p_android_version text, p_device text, p_message text, p_stack text)
CREATE OR REPLACE FUNCTION public.zy_report_app_event(p_kind text, p_app_version text DEFAULT NULL::text, p_android_version text DEFAULT NULL::text, p_device text DEFAULT NULL::text, p_message text DEFAULT NULL::text, p_stack text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_uid uuid := (select auth.uid());
begin
  if p_kind not in ('crash','launch') then return; end if;
  if (select count(*) from public.app_crash_reports where created_at > now() - interval '1 minute') >= 120 then return; end if;
  if v_uid is not null and (select count(*) from public.app_crash_reports where user_id = v_uid and created_at > now() - interval '1 hour') >= 40 then return; end if;
  insert into public.app_crash_reports(kind, app_version, android_version, device, message, stack, user_id)
  values (p_kind, left(coalesce(p_app_version,''), 40), left(coalesce(p_android_version,''), 40),
          left(coalesce(p_device,''), 80), left(coalesce(p_message,''), 500), left(coalesce(p_stack,''), 8000), v_uid);
end;
$function$


-- public.zy_reset_member_permissions(p_membership_id uuid)
CREATE OR REPLACE FUNCTION public.zy_reset_member_permissions(p_membership_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_m public.workspace_members%rowtype; v_deleted int;
begin
  select * into v_m from public.workspace_members where id = p_membership_id;
  if not found then raise exception 'العضوية غير موجودة.'; end if;
  if not public.zy_can_manage_team(v_m.workspace_id) then
    raise exception 'لا تملك صلاحية إدارة فريق هذا المتجر.';
  end if;

  delete from public.workspace_member_permissions where membership_id = p_membership_id;
  get diagnostics v_deleted = row_count;
  return 'أُعيدت الصلاحيات الافتراضية (حُذف ' || v_deleted || ' استثناء)';
end;
$function$


-- public.zy_restore_product(p_product_id uuid)
CREATE OR REPLACE FUNCTION public.zy_restore_product(p_product_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_store uuid; v_archived timestamptz; v_stock integer;
begin
  select store_id, archived_at, archived_stock into v_store, v_archived, v_stock
    from public.products where id = p_product_id;
  if v_store is null then raise exception 'المنتج غير موجود.'; end if;
  if not private.can_manage_product(v_store) then
    raise exception 'لا تملك صلاحية استرجاع هذا المنتج.';
  end if;
  if v_archived is null then raise exception 'المنتج غير مؤرشف.'; end if;

  update public.products
     set stock_quantity = coalesce(v_stock, 0),
         archived_stock = null,
         archived_at    = null,
         updated_at     = now()
   where id = p_product_id;

  insert into public.audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
  values (auth.uid(), v_store, 'product.restored', 'product', p_product_id,
          jsonb_build_object('stock_restored', coalesce(v_stock, 0)));

  return 'استُرجع المنتج، وهو غير منشور حتى تنشره.';
end $function$


-- public.zy_review_account_request(p_request_id uuid, p_approve boolean, p_note text)
CREATE OR REPLACE FUNCTION public.zy_review_account_request(p_request_id uuid, p_approve boolean, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_req public.account_requests%rowtype;
  v_role text;
  v_allowed boolean := false;
begin
  if v_uid is null then
    raise exception 'يجب تسجيل الدخول أولًا.' using errcode = '42501';
  end if;

  select *
    into v_req
    from public.account_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'الطلب غير موجود.';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'تمت مراجعة هذا الطلب مسبقًا.';
  end if;
  if v_req.workspace_id is not null then
    raise exception 'طلبات فريق المتجر يجب مراجعتها عبر مسار إدارة فريق المتجر.';
  end if;

  v_role := v_req.requested_role;
  v_allowed := case
    when v_role = 'merchant' then
      private.is_platform_admin()
      and private.has_platform_permission('platform.merchants.approve')
    else
      private.is_platform_admin()
      and private.has_platform_permission('platform.users.manage')
  end;

  if not v_allowed then
    raise exception 'لا تملك صلاحية اعتماد هذا النوع من طلبات الحسابات.';
  end if;

  if p_approve then
    update public.profiles p
       set role = case
                    when coalesce(p.role, 'customer') = 'customer' then v_role
                    else p.role
                  end,
           account_type = case
                            when coalesce(p.account_type, 'individual') = 'individual'
                              then v_role
                            else p.account_type
                          end,
           account_status = 'active',
           is_verified = case when v_role = 'merchant' then true else p.is_verified end,
           updated_at = now()
     where p.id = v_req.user_id;
  else
    update public.profiles
       set account_status = 'rejected',
           updated_at = now()
     where id = v_req.user_id;
  end if;

  update public.account_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_at = now(),
         reviewed_by = v_uid,
         review_note = coalesce(p_note, '')
   where id = p_request_id;

  insert into public.audit_log(
    actor_user_id, action, target_type, target_id, details
  )
  values (
    v_uid,
    case when p_approve then 'account.approved' else 'account.rejected' end,
    'account',
    v_req.user_id,
    jsonb_build_object('request_id', p_request_id, 'role', v_role, 'note', coalesce(p_note, ''))
  );

  return jsonb_build_object(
    'approved', p_approve,
    'role', case when p_approve then v_role else null end,
    'user_id', v_req.user_id
  );
end;
$function$


-- public.zy_review_payment_proof(p_proof_id uuid, p_decision text, p_note text)
CREATE OR REPLACE FUNCTION public.zy_review_payment_proof(p_proof_id uuid, p_decision text, p_note text DEFAULT ''::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_proof public.payment_proofs%rowtype;
  v_order public.orders%rowtype;
  v_note text := coalesce(btrim(p_note), '');
  v_total bigint := 0;
  v_paid bigint := 0;
  v_existing_approved integer := 0;
begin
  if v_uid is null then
    raise exception 'سجّل الدخول أولًا.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'القرار يجب أن يكون approve أو reject.';
  end if;

  select * into v_proof
    from public.payment_proofs
   where id = p_proof_id;
  if not found then
    raise exception 'الإيصال غير موجود.';
  end if;

  select * into v_order
    from public.orders
   where id = v_proof.order_id
   for update;
  if not found then
    raise exception 'تعذّر العثور على الطلب المرتبط بالإيصال.';
  end if;

  if v_proof.status <> 'pending' then
    raise exception 'تمت مراجعة هذا الإيصال سابقاً.';
  end if;

  if p_decision = 'approve' then
    if v_order.status = 'cancelled' then
      raise exception 'لا يمكن اعتماد إيصال لطلب ملغى.';
    end if;
    if v_proof.store_id is null or v_proof.store_id is distinct from v_order.store_id then
      raise exception 'الإيصال غير مرتبط بمتجر الطلب الصحيح.';
    end if;

    v_total := coalesce(
      v_order.total_yer,
      coalesce(v_order.subtotal_yer, 0)
        - coalesce(v_order.discount_yer, 0)
        + coalesce(v_order.shipping_yer, 0)
    );

    select coalesce(sum(p.amount_yer), 0)
      into v_paid
      from public.order_payments p
     where p.order_id = v_order.id
       and p.status = 'collected';

    if v_paid + v_proof.amount_yer > v_total then
      raise exception 'لا يمكن اعتماد الإيصال لأن المبلغ يتجاوز المتبقي على الطلب.';
    end if;

    select count(*) into v_existing_approved
      from public.payment_proofs pp
     where pp.order_id = v_order.id
       and pp.status = 'approved'
       and pp.id <> p_proof_id;
    if v_existing_approved > 0 then
      raise exception 'يوجد إيصال معتمد مسبقاً لهذا الطلب.';
    end if;
  end if;

  perform public.review_payment_proof(p_proof_id, p_decision, v_note);

  select * into v_proof
    from public.payment_proofs
   where id = p_proof_id;

  if p_decision = 'approve' then
    insert into public.order_payments(
      order_id, workspace_id, amount_yer, method, reference, status, collected_by
    )
    values (
      v_proof.order_id, v_proof.store_id, v_proof.amount_yer,
      coalesce(v_proof.method, 'bank_transfer'),
      'proof:' || p_proof_id::text, 'collected', v_uid
    )
    on conflict (order_id, reference) where reference like 'proof:%'
    do nothing;

    insert into public.notifications(
      user_id, type, title_ar, body_ar, target_type, target_id
    )
    values (
      v_order.user_id, 'payment', 'تم تأكيد دفعتك',
      'اعتمد المتجر إيصال الدفع للطلب ' || coalesce(v_order.order_number, '') || '.',
      'order', v_order.id
    );

    return 'تم اعتماد الإيصال وتسجيل الدفعة.';
  else
    insert into public.notifications(
      user_id, type, title_ar, body_ar, target_type, target_id
    )
    values (
      v_order.user_id, 'payment', 'إيصال الدفع مرفوض',
      'لم يُعتمد إيصال الدفع للطلب ' || coalesce(v_order.order_number, '')
        || case when v_note <> '' then ' — ' || v_note else '' end
        || '. يمكنك رفع إيصال جديد.',
      'order', v_order.id
    );

    return 'تم رفض الإيصال.';
  end if;
end;
$function$


-- public.zy_review_return(p_return_id uuid, p_decision text, p_note text)
CREATE OR REPLACE FUNCTION public.zy_review_return(p_return_id uuid, p_decision text, p_note text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_store uuid;
begin
  select store_id into v_store from public.order_returns where id = p_return_id;
  if v_store is null then raise exception 'return request not found'; end if;
  if not (private.is_platform_admin() or private.has_workspace_permission(v_store, 'orders.manage')) then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  return public.review_order_return(
    p_return_id,
    case lower(btrim(coalesce(p_decision, '')))
      when 'approved' then 'approve'
      when 'approve' then 'approve'
      when 'rejected' then 'reject'
      when 'reject' then 'reject'
      else lower(btrim(coalesce(p_decision, '')))
    end,
    coalesce(p_note, '')
  );
end;
$function$


-- public.zy_save_coupon(p_workspace_id uuid, p_coupon_id uuid, p_code text, p_discount_percent numeric, p_max_discount_yer bigint, p_min_subtotal_yer bigint, p_usage_limit integer, p_days_valid integer)
CREATE OR REPLACE FUNCTION public.zy_save_coupon(p_workspace_id uuid, p_coupon_id uuid, p_code text, p_discount_percent numeric, p_max_discount_yer bigint, p_min_subtotal_yer bigint, p_usage_limit integer, p_days_valid integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := p_coupon_id;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_uid uuid := (select auth.uid());
begin
  if not (private.is_platform_admin() or private.has_workspace_permission(p_workspace_id, 'offers.manage')) then
    raise exception 'offers permission required' using errcode = '42501';
  end if;
  if length(v_code) < 3 or length(v_code) > 24 then
    raise exception 'coupon code must be 3..24 characters';
  end if;
  if p_discount_percent is null or p_discount_percent <= 0 or p_discount_percent > 90 then
    raise exception 'discount must be between 1 and 90 percent';
  end if;

  if v_id is null then
    insert into public.coupons (
      workspace_id, code, discount_percent, max_discount_yer, min_subtotal_yer,
      usage_limit, ends_at, is_active, created_by
    ) values (
      p_workspace_id, v_code, p_discount_percent,
      nullif(p_max_discount_yer, 0), coalesce(p_min_subtotal_yer, 0),
      nullif(p_usage_limit, 0),
      case when coalesce(p_days_valid, 0) > 0 then now() + make_interval(days => p_days_valid) else null end,
      true, v_uid
    ) returning id into v_id;
  else
    update public.coupons
       set code = v_code,
           discount_percent = p_discount_percent,
           max_discount_yer = nullif(p_max_discount_yer, 0),
           min_subtotal_yer = coalesce(p_min_subtotal_yer, 0),
           usage_limit = nullif(p_usage_limit, 0),
           ends_at = case when coalesce(p_days_valid, 0) > 0
                          then now() + make_interval(days => p_days_valid) else ends_at end
     where id = v_id and workspace_id = p_workspace_id;
    if not found then raise exception 'coupon not found'; end if;
  end if;
  return v_id;
end;
$function$


-- public.zy_save_shipping_zone(p_workspace_id uuid, p_zone_id uuid, p_city text, p_district text, p_fee_yer bigint, p_days_min integer, p_days_max integer, p_is_active boolean)
CREATE OR REPLACE FUNCTION public.zy_save_shipping_zone(p_workspace_id uuid, p_zone_id uuid, p_city text, p_district text, p_fee_yer bigint, p_days_min integer, p_days_max integer, p_is_active boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid := p_zone_id;
begin
  if not (private.is_platform_admin() or private.has_workspace_permission(p_workspace_id, 'orders.manage')) then
    raise exception 'order management permission required' using errcode = '42501';
  end if;
  if btrim(coalesce(p_city, '')) = '' then
    raise exception 'city is required';
  end if;
  if p_fee_yer is null or p_fee_yer < 0 or p_fee_yer > 100000 then
    raise exception 'invalid shipping fee';
  end if;
  if coalesce(p_days_min, 0) < 0 or coalesce(p_days_max, 0) < coalesce(p_days_min, 0) then
    raise exception 'invalid delivery days';
  end if;

  if v_id is null then
    insert into public.shipping_zones (workspace_id, city, district, fee_yer, days_min, days_max, is_active)
    values (p_workspace_id, btrim(p_city), btrim(coalesce(p_district, '')), p_fee_yer,
            nullif(p_days_min, 0), nullif(p_days_max, 0), coalesce(p_is_active, true))
    returning id into v_id;
  else
    update public.shipping_zones
       set city = btrim(p_city),
           district = btrim(coalesce(p_district, '')),
           fee_yer = p_fee_yer,
           days_min = nullif(p_days_min, 0),
           days_max = nullif(p_days_max, 0),
           is_active = coalesce(p_is_active, true)
     where id = v_id and workspace_id = p_workspace_id;
    if not found then raise exception 'shipping zone not found'; end if;
  end if;
  return v_id;
end;
$function$


-- public.zy_set_admin_role(p_user_id uuid, p_make_admin boolean)
CREATE OR REPLACE FUNCTION public.zy_set_admin_role(p_user_id uuid, p_make_admin boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_email text;
begin
  if not private.is_developer() then
    raise exception 'تغيير أدوار إدارة المنصة لمطوّر النظام فقط.';
  end if;
  if exists (select 1 from private.developer_accounts d where d.user_id = p_user_id) then
    raise exception 'حساب المطوّر محمي من تغيير الدور.';
  end if;
  select p.email into v_email from public.profiles p where p.id = p_user_id;
  if v_email is null then raise exception 'المستخدم غير موجود.'; end if;

  if p_make_admin then
    update public.profiles
       set role = 'system_admin',
           account_type = 'platform',
           account_status = 'active'
     where id = p_user_id;
    return 'رُفع ' || v_email || ' إلى مدير نظام (بلا صلاحيات حتى تمنحها له).';
  else
    delete from public.platform_permission_grants where user_id = p_user_id;
    update public.profiles set role = 'customer', account_type = 'individual' where id = p_user_id;
    return 'أُنزل ' || v_email || ' إلى عميل وسُحبت صلاحياته.';
  end if;
end;
$function$


-- public.zy_set_coupon_active(p_coupon_id uuid, p_active boolean)
CREATE OR REPLACE FUNCTION public.zy_set_coupon_active(p_coupon_id uuid, p_active boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_store uuid;
begin
  select workspace_id into v_store from public.coupons where id = p_coupon_id;
  if v_store is null then return false; end if;
  if not (private.is_platform_admin() or private.has_workspace_permission(v_store, 'offers.manage')) then
    raise exception 'offers permission required' using errcode = '42501';
  end if;
  update public.coupons set is_active = p_active where id = p_coupon_id;
  return true;
end;
$function$


-- public.zy_set_platform_permission(p_user_id uuid, p_permission_code text, p_allowed boolean)
CREATE OR REPLACE FUNCTION public.zy_set_platform_permission(p_user_id uuid, p_permission_code text, p_allowed boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_email text; v_ok boolean;
begin
  if not private.is_developer() then
    raise exception 'منح صلاحيات المنصة لمطوّر النظام فقط.';
  end if;
  if not exists (select 1 from public.permission_catalog c where c.code = p_permission_code and c.is_active) then
    raise exception 'صلاحية غير معروفة: %', p_permission_code;
  end if;
  if p_allowed and exists (select 1 from private.developer_accounts d where d.user_id = p_user_id) then
    return 'حساب المطوّر يملك كل الصلاحيات أصلًا.';
  end if;

  select p.email into v_email from public.profiles p where p.id = p_user_id;
  if v_email is null then raise exception 'المستخدم غير موجود.'; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_user_id and (p.role in ('system_admin','admin') or private.is_developer_account(p.id))
  ) then
    raise exception 'الصلاحيات تُمنح لحسابات إدارة المنصة فقط — ارفع الحساب إلى مدير نظام أولًا.';
  end if;

  v_ok := private.has_platform_permission(p_permission_code);
  insert into public.platform_permission_grants(user_id, permission_code, allowed, granted_by, granted_at)
  values (p_user_id, p_permission_code, p_allowed, (select auth.uid()), now())
  on conflict (user_id, permission_code) do update
    set allowed = excluded.allowed, granted_by = excluded.granted_by, granted_at = now();

  return (case when p_allowed then 'مُنحت ' else 'سُحبت ' end) || p_permission_code || ' لـ ' || v_email;
end;
$function$


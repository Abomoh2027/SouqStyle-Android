-- Fix inventory movement updates for negative deltas.
-- CHECK(quantity >= 0) is evaluated before ON CONFLICT resolution; a negative
-- excluded row therefore fails before the matching branch row can be updated.
-- Update an existing row first, lock/recheck if necessary, and only insert when
-- a positive adjustment creates a previously absent branch-inventory row.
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
  v_current_quantity integer;
begin
  if new.branch_id is null then
    return new;
  end if;

  if new.reason in ('manual_adjustment', 'restock', 'return_approved') then
    if new.variant_id is null then
      update public.store_branch_inventory
         set quantity = quantity + new.quantity_delta,
             updated_at = now()
       where branch_id = new.branch_id
         and product_id = new.product_id
         and variant_id is null
         and quantity + new.quantity_delta >= 0;

      if not found then
        select quantity into v_current_quantity
          from public.store_branch_inventory
         where branch_id = new.branch_id
           and product_id = new.product_id
           and variant_id is null
         for update;

        if found then
          if v_current_quantity + new.quantity_delta < 0 then
            raise exception 'branch inventory cannot become negative';
          end if;

          update public.store_branch_inventory
             set quantity = quantity + new.quantity_delta,
                 updated_at = now()
           where branch_id = new.branch_id
             and product_id = new.product_id
             and variant_id is null
             and quantity + new.quantity_delta >= 0;

          if not found then
            raise exception 'branch inventory could not be updated safely';
          end if;
        else
          if new.quantity_delta < 0 then
            raise exception 'branch inventory row missing; cannot reduce stock';
          end if;

          begin
            insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
            values(new.workspace_id, new.branch_id, new.product_id, null, new.quantity_delta);
          exception when unique_violation then
            update public.store_branch_inventory
               set quantity = quantity + new.quantity_delta,
                   updated_at = now()
             where branch_id = new.branch_id
               and product_id = new.product_id
               and variant_id is null
               and quantity + new.quantity_delta >= 0;

            if not found then
              raise exception 'branch inventory could not be updated safely';
            end if;
          end;
        end if;
      end if;
    else
      update public.store_branch_inventory
         set quantity = quantity + new.quantity_delta,
             updated_at = now()
       where branch_id = new.branch_id
         and product_id = new.product_id
         and variant_id = new.variant_id
         and quantity + new.quantity_delta >= 0;

      if not found then
        select quantity into v_current_quantity
          from public.store_branch_inventory
         where branch_id = new.branch_id
           and product_id = new.product_id
           and variant_id = new.variant_id
         for update;

        if found then
          if v_current_quantity + new.quantity_delta < 0 then
            raise exception 'branch inventory cannot become negative';
          end if;

          update public.store_branch_inventory
             set quantity = quantity + new.quantity_delta,
                 updated_at = now()
           where branch_id = new.branch_id
             and product_id = new.product_id
             and variant_id = new.variant_id
             and quantity + new.quantity_delta >= 0;

          if not found then
            raise exception 'branch inventory could not be updated safely';
          end if;
        else
          if new.quantity_delta < 0 then
            raise exception 'branch inventory row missing; cannot reduce stock';
          end if;

          begin
            insert into public.store_branch_inventory(workspace_id, branch_id, product_id, variant_id, quantity)
            values(new.workspace_id, new.branch_id, new.product_id, new.variant_id, new.quantity_delta);
          exception when unique_violation then
            update public.store_branch_inventory
               set quantity = quantity + new.quantity_delta,
                   updated_at = now()
             where branch_id = new.branch_id
               and product_id = new.product_id
               and variant_id = new.variant_id
               and quantity + new.quantity_delta >= 0;

            if not found then
              raise exception 'branch inventory could not be updated safely';
            end if;
          end;
        end if;
      end if;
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
         where b.workspace_id = v_allocation.workspace_id
           and b.is_primary;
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
         set branch_stock_deducted = false,
             status = 'released'
       where order_item_id = v_allocation.order_item_id;
    end loop;

    update public.order_branch_allocations
       set status = 'released'
     where order_id = v_order_id
       and status = 'pending';
  end if;

  return new;
end;
$function$

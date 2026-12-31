-- KMSVN production database migration
-- Align store team roles with least-privilege scopes and allow delivery staff
-- to read only the order and items associated with their assigned shipment.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.store_members
    WHERE member_role IN (
      'sales_manager','sales_staff','marketing_manager','marketing_staff',
      'delivery','delivery_manager','delivery_staff',
      'customer_service_manager','customer_service_staff'
    )
      AND is_active
      AND NOT is_deleted
  ) THEN
    RAISE EXCEPTION 'Active memberships use a role being revised; aborting to avoid an unreviewed permission change.';
  END IF;
END $$;

DELETE FROM public.ref_member_role_permissions
WHERE member_role IN (
  'sales_manager','sales_staff','marketing_manager','marketing_staff',
  'delivery','delivery_manager','delivery_staff',
  'customer_service_manager','customer_service_staff'
);

INSERT INTO public.ref_member_role_permissions (member_role, permission_code) VALUES
  ('sales_manager','orders.view'),
  ('sales_manager','orders.manage'),
  ('sales_manager','payments.view'),
  ('sales_manager','reports.view'),
  ('sales_manager','shipments.view'),
  ('sales_staff','orders.view'),
  ('sales_staff','orders.manage'),

  ('marketing_manager','offers.view'),
  ('marketing_manager','offers.manage'),
  ('marketing_manager','reports.view'),
  ('marketing_staff','offers.view'),

  ('customer_service_manager','orders.view'),
  ('customer_service_manager','payments.view'),
  ('customer_service_manager','support.reply'),
  ('customer_service_staff','support.reply'),

  ('delivery_manager','orders.view'),
  ('delivery_manager','shipments.manage'),
  ('delivery_manager','shipments.update'),
  ('delivery_manager','shipments.view'),
  ('delivery_staff','shipments.update'),
  ('delivery_staff','shipments.view'),
  ('delivery','shipments.update'),
  ('delivery','shipments.view')
ON CONFLICT (member_role, permission_code) DO NOTHING;

DROP POLICY IF EXISTS orders_read_assigned_shipment ON public.orders;
CREATE POLICY orders_read_assigned_shipment
ON public.orders
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.shipments sh
    WHERE sh.order_id = orders.id
      AND NOT sh.is_deleted
      AND private.can_view_shipment(sh.id)
  )
);

DROP POLICY IF EXISTS order_items_read_assigned_shipment ON public.order_items;
CREATE POLICY order_items_read_assigned_shipment
ON public.order_items
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.shipments sh ON sh.order_id = o.id
    WHERE o.id = order_items.order_id
      AND NOT o.is_deleted
      AND NOT sh.is_deleted
      AND private.can_view_shipment(sh.id)
  )
);

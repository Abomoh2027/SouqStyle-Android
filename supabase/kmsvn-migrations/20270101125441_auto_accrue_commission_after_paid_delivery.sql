-- Automatically create the commission accrual ledger when an order is delivered.
-- The existing order status guard requires full confirmed payment before delivery.
CREATE OR REPLACE FUNCTION private.record_delivered_order_commission()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.status = 'delivered'::public.order_status
     AND OLD.status IS DISTINCT FROM NEW.status THEN
    -- Accrue only after the delivery guard has confirmed full payment.
    -- This does not mark the platform fee as collected.
    PERFORM public.settle_order_commission(NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.record_delivered_order_commission() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_auto_settle_delivered_order_commission ON public.orders;
CREATE TRIGGER trg_auto_settle_delivered_order_commission
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (
  NEW.status = 'delivered'::public.order_status
  AND OLD.status IS DISTINCT FROM NEW.status
)
EXECUTE FUNCTION private.record_delivered_order_commission();

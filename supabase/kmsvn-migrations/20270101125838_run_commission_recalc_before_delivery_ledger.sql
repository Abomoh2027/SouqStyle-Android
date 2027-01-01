-- Ensure the commission recalculation trigger runs before delivered ledger accrual.
-- Same-timing PostgreSQL triggers execute alphabetically by trigger name.
DROP TRIGGER IF EXISTS trg_auto_settle_delivered_order_commission ON public.orders;

CREATE TRIGGER trg_z_auto_settle_delivered_order_commission
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (
  NEW.status = 'delivered'::public.order_status
  AND OLD.status IS DISTINCT FROM NEW.status
)
EXECUTE FUNCTION private.record_delivered_order_commission();

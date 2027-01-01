// Static regression check for automatic commission accrual after paid delivery.
const migration = await Deno.readTextFile(
  new URL("../kmsvn-migrations/20270101125441_auto_accrue_commission_after_paid_delivery.sql", import.meta.url),
);
Deno.test("delivered-order trigger invokes the guarded commission ledger function", () => {
  for (const token of [
    "private.record_delivered_order_commission()",
    "SECURITY DEFINER",
    "SET search_path TO ''",
    "public.settle_order_commission(NEW.id)",
    "trg_auto_settle_delivered_order_commission",
    "AFTER UPDATE OF status ON public.orders",
    "NEW.status = 'delivered'::public.order_status",
    "REVOKE ALL ON FUNCTION private.record_delivered_order_commission() FROM PUBLIC, anon, authenticated",
  ]) {
    if (!migration.includes(token)) throw new Error("Delivered commission migration missing: " + token);
  }
  if (/UPDATE\s+public\.order_commissions\s+SET\s+status\s*=\s*'collected'/i.test(migration)) {
    throw new Error("Delivery may accrue commission but must not mark the fee as collected.");
  }
});

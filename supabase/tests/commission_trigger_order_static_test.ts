// Static regression check for deterministic commission trigger order.
const migration = await Deno.readTextFile(
  new URL("../kmsvn-migrations/20270101125838_run_commission_recalc_before_delivery_ledger.sql", import.meta.url),
);
Deno.test("commission recalculation trigger sorts before delivery ledger trigger", () => {
  for (const token of [
    "DROP TRIGGER IF EXISTS trg_auto_settle_delivered_order_commission",
    "CREATE TRIGGER trg_z_auto_settle_delivered_order_commission",
    "AFTER UPDATE OF status ON public.orders",
    "private.record_delivered_order_commission()",
  ]) {
    if (!migration.includes(token)) throw new Error("Trigger-order migration missing: " + token);
  }
  if (migration.indexOf("trg_z_auto_settle_delivered_order_commission") < 0) {
    throw new Error("The delivery ledger trigger must retain the z-prefixed sort order.");
  }
});

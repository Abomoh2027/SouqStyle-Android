// Static checks for auditable commission collection and collectible-balance reporting.
const collectionMigration = await Deno.readTextFile(
  new URL("../kmsvn-migrations/20270101130200_add_auditable_commission_collection_with_fifo_allocations.sql", import.meta.url),
);
const reportMigration = await Deno.readTextFile(
  new URL("../kmsvn-migrations/20270101130250_report_only_delivered_uncollected_commission_balances.sql", import.meta.url),
);

Deno.test("commission collections are auditable, store-scoped and append-only for clients", () => {
  for (const token of [
    "CREATE TABLE IF NOT EXISTS public.commission_collections",
    "CREATE TABLE IF NOT EXISTS public.commission_collection_allocations",
    "FOREIGN KEY(store_id,order_id)",
    "GRANT SELECT ON public.commission_collections,public.commission_collection_allocations TO authenticated",
    "REVOKE ALL ON FUNCTION public.record_commission_collection(uuid,numeric,text,text) FROM PUBLIC,anon",
    "private.has_system_permission('commissions.report')",
    "FOR UPDATE OF oc",
  ]) {
    if (!collectionMigration.includes(token)) throw new Error("Collection migration missing: " + token);
  }
  if (/GRANT\s+(INSERT|UPDATE|DELETE|ALL).*commission_collection/i.test(collectionMigration)) {
    throw new Error("Clients must not directly mutate collection or allocation records.");
  }
});

Deno.test("collections allocate only delivered ledger-backed commission and support partial payments", () => {
  for (const token of [
    "o.status='delivered'",
    "JOIN public.commission_ledger l ON l.order_id=o.id",
    "commission_collection_allocations",
    "v_alloc:=least(v_remaining,v_row.commission-v_row.allocated)",
    "SET status='collected'",
  ]) {
    if (!collectionMigration.includes(token)) throw new Error("Collection allocation guard missing: " + token);
  }
});

Deno.test("collection reports and reminders exclude unfulfilled and already collected balances", () => {
  for (const token of [
    "o.status='delivered'",
    "JOIN public.commission_ledger l ON l.order_id=o.id",
    "greatest(oc.commission-coalesce(a.allocated,0),0)",
    "commission_collection_allocations",
  ]) {
    if (!reportMigration.includes(token)) throw new Error("Collectible balance reporting missing: " + token);
  }
});

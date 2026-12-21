// Source-level regression checks for the authenticated order API.
// Run from the repository root:
// deno test supabase/tests/order_routes_security_static_test.ts

const source = await Deno.readTextFile(
  new URL("../functions/anqah-api/routes_orders.ts", import.meta.url),
);

function block(startMarker: string, endMarker?: string): string {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error("Missing source marker: " + startMarker);
  const end = endMarker ? source.indexOf(endMarker, start + startMarker.length) : -1;
  return source.slice(start, end < 0 ? source.length : end);
}

function has(text: string, token: string, label: string): void {
  if (!text.includes(token)) throw new Error(label + ": missing " + token);
}

Deno.test("store order listing is scoped by orders.view for the requested store", () => {
  const get = block("async function ordersGet", "async function ordersPost");
  has(get, 'hasPerm(perms, "orders.view", wid)', "seller workspaceId");
  has(get, "eq(s.orders.storeId, wid)", "seller workspace query");
  has(get, 'hasPerm(perms, "orders.view", id)', "seller membership list");
  has(get, 'hasPerm(perms, "orders.view_all")', "platform all-orders grant");
});

Deno.test("order status changes require ownership or orders.manage for that order store", () => {
  const patch = block("async function ordersPatch");
  has(patch, 'hasPerm(perms, "orders.manage", existing.storeId || undefined)', "store order management");
  has(patch, "existing.userId === user.id", "customer ownership");
  has(patch, 'awaiting_confirmation: ["confirmed", "cancelled"]', "initial status transitions");
  has(patch, 'shipped: ["delivered"]', "shipping status transitions");
  has(patch, "eq(s.orders.status, existing.status)", "compare-and-set status update");
});

Deno.test("status-triggered audit and restock events receive the verified app user identity", () => {
  const patch = block("async function ordersPatch");
  has(patch, "db.transaction(async (tx)", "transactional state update");
  has(patch, "set_config('request.jwt.claim.sub'", "trigger actor identity");
  has(patch, "${user.id}::text", "verified app-session user id");
  has(patch, "tx.update(s.orders)", "transaction-bound update");
});

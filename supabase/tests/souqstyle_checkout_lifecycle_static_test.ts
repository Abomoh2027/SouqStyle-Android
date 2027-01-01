// Source-level regression checks for the KMSVN checkout and order lifecycle.
// Run from the repository root:
// deno test --allow-read=supabase/functions/souqstyle-api/index.ts supabase/tests/souqstyle_checkout_lifecycle_static_test.ts

const source = await Deno.readTextFile(
  new URL("../functions/souqstyle-api/index.ts", import.meta.url),
);

function block(startMarker: string, endMarker: string): string {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error("Missing source marker: " + startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  if (end < 0) throw new Error("Missing end marker: " + endMarker);
  return source.slice(start, end);
}

function has(text: string, token: string, label: string): void {
  if (!text.includes(token)) throw new Error(label + ": missing " + token);
}

Deno.test("checkout uses the database transaction and server-calculated order totals", () => {
  const orders = block("async function ordersRoute", "async function route");
  has(orders, 'rest("rpc/create_order_v2"', "transactional checkout RPC");
  has(orders, "p_items:items", "cart item payload");
  has(orders, "p_payment_method:payment", "selected payment method");
  has(orders, "p_shipping_method:shipping", "selected shipping method");
  has(orders, "cart_items?user_id=eq.", "clear only the authenticated customer's cart");
});

Deno.test("checkout response includes persisted order items for every split store order", () => {
  const orders = block("async function ordersRoute", "async function route");
  has(orders, "const [paymentRows,itemRows]=ids.length", "parallel order/payment readback");
  has(orders, 'order_items?select=id,order_id,product_id,variant_id,product_name,unit_price,qty,store_id&order_id=in.(', "persisted order item readback");
  has(orders, "(itemRows||[]).filter((it: any)=>it.order_id===x.id)", "items grouped by their own order");
});

Deno.test("customers can submit transfer proof but cannot approve payment from the API", () => {
  const payments = block("async function paymentsRoute", "async function returnsRoute");
  has(payments, 'status=in.(pending,awaiting_confirmation)', "only awaiting payments are eligible for proof submission");
  has(payments, "payment.payment_method===\"cash_on_delivery\"", "cash-on-delivery proof rejection");
  has(payments, "patch.proof_url=proofPath", "receipt is attached to the pending payment");
  has(payments, "patch.reference_no=referenceNo", "transfer reference is attached to the pending payment");
  if (/status\s*:\s*["']paid["']/.test(payments)) {
    throw new Error("Customer payment route must never set a payment to paid.");
  }
});

Deno.test("order status API accepts only the supported fulfillment transitions", () => {
  const orders = block("async function ordersRoute", "async function route");
  has(orders, '["confirmed","shipped","delivered","cancelled"]', "allowed target statuses");
  has(orders, 'awaiting_confirmation:"confirmed"', "client-facing awaiting confirmation mapping");
  has(orders, 'await rest("orders?id=eq."', "database transition guard remains authoritative");
});

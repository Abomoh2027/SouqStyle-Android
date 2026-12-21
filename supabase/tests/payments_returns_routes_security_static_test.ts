// Static authorization and input-hardening checks for payment / return Edge routes.
// Run from the repository root:
// deno test supabase/tests/payments_returns_routes_security_static_test.ts

const root = new URL("../functions/anqah-api/", import.meta.url);
const index = await Deno.readTextFile(new URL("index.ts", root));
const source = await Deno.readTextFile(new URL("routes_payments_returns.ts", root));

function contains(text: string, marker: string, label: string): void {
  if (!text.includes(marker)) throw new Error(label + ": missing " + marker);
}

Deno.test("payments and returns are registered as separate Edge API routes", () => {
  contains(index, 'case "/api/payments": return await paymentsRoute(req, url);', "payments route");
  contains(index, 'case "/api/returns": return await returnsRoute(req, url);', "returns route");
  contains(index, 'import { paymentsRoute, returnsRoute } from "./routes_payments_returns.ts";', "route import");
});

Deno.test("custom app sessions are required and mapped to auth.uid only within a transaction", () => {
  contains(source, "currentUser(req)", "custom session authentication");
  contains(source, "db.transaction(async (tx)", "transaction scope");
  contains(source, "set_config('request.jwt.claim.sub'", "claim context");
  contains(source, "true)", "transaction-local claim setting");
});

Deno.test("payment proof upload is owner-bound and validates file bytes and size", () => {
  contains(source, "where id = ${orderId}::uuid", "order lookup");
  contains(source, "and user_id = ${user.id}::uuid", "order owner check");
  contains(source, "MAX_PROOF_BYTES = 5 * 1024 * 1024", "file-size limit");
  contains(source, "isJpeg", "JPEG signature");
  contains(source, "isPng", "PNG signature");
  contains(source, "isWebp", "WEBP signature");
  contains(source, 'user.id + "/" + orderId + "/"', "owner/order storage path");
});

Deno.test("payment proof reads and review stay scoped to the requested store or customer", () => {
  contains(source, 'hasPerm(perms, "orders.view", workspaceId)', "store proof view grant");
  contains(source, "zy_store_payment_proofs", "store proof queue RPC");
  contains(source, "zy_my_payment_proofs", "customer proof list RPC");
  contains(source, "zy_review_payment_proof", "payment proof review RPC");
  contains(source, "record_order_payment", "collected payment RPC");
  contains(source, "expiresIn: 900", "short-lived private image URLs");
});

Deno.test("return workflows use owner-only requests and order-management review grants", () => {
  contains(source, 'hasPerm(perms, "orders.manage", workspaceId)', "store return queue grant");
  contains(source, 'hasPerm(perms, "orders.view_all")', "platform return view grant");
  contains(source, "zy_my_returns", "customer return list RPC");
  contains(source, "zy_store_returns", "store return queue RPC");
  contains(source, "zy_admin_returns", "platform return list RPC");
  contains(source, "request_order_return", "customer return request RPC");
  contains(source, "zy_review_return", "store return review RPC");
  contains(source, "zy_refund_return", "refund reference RPC");
});

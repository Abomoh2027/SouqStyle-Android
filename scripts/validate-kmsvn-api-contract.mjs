import fs from "node:fs";
import assert from "node:assert/strict";

const api = fs.readFileSync("supabase/functions/souqstyle-api/index.ts", "utf8");

const requiredRoutes = [
  'path === "/api/auth"',
  'path === "/api/profile"',
  'path === "/api/profile/password"',
  'path === "/api/profile/avatar"',
  'path === "/api/products"',
  'path === "/api/cart"',
  'path === "/api/favorites"',
  'path === "/api/notifications"',
  'path === "/api/addresses"',
  'path === "/api/orders"',
  'path === "/api/shipments"',
  'path === "/api/payments"',
  'path === "/api/returns"',
  'path === "/api/team"',
  'path === "/api/admin"',
];
for (const route of requiredRoutes) assert.ok(api.includes(route), `Missing API route: ${route}`);

assert.match(api, /authFetch\("\/user",\s*"GET"/, "Protected requests must validate the Auth JWT");
assert.match(api, /rpc\/my_system_permissions/, "System permissions must be resolved from the current user's grants");
assert.match(api, /rpc\/add_cart_item/, "Cart writes must use the atomic RPC");
assert.match(api, /rpc\/create_order_v2/, "Checkout must use the database order transaction");
assert.match(api, /rpc\/save_store_product_v2/, "Product writes must use the store-scoped save RPC");
assert.match(api, /rpc\/adjust_stock/, "Inventory changes must use the movement-ledger RPC");
assert.match(api, /rpc\/review_account_request/, "Account reviews must use the guarded review RPC");
assert.match(api, /rpc\/grant_system_permission/, "Platform permission grants must use the developer-only RPC");
assert.match(api, /payment-proofs/, "Payment receipts must use private object storage");
assert.match(api, /storage\/v1\/object\/sign/, "Private files must be accessed by signed URLs");
assert.match(api, /private developer|is_developer|developer/, "Developer checks must remain explicit");
assert.doesNotMatch(api, /SUPABASE_SERVICE_ROLE_KEY|service_role\s*[:=]/, "Client API must not embed or use a service-role secret");
assert.doesNotMatch(api, /kmsvnkjethemjvwtafgp\.supabase\.co\/rest\/v1/, "Do not hardcode a direct database URL in client-facing code");


const client = fs.readFileSync("www/app.js", "utf8");
assert.match(client, /kmsvnkjethemjvwtafgp\\.supabase\\.co\\/functions\\/v1\\/souqstyle-api/, "Android client must target the KMSVN API");
assert.match(client, /Authorization = `Bearer \\${state.token}`/, "Android client must send Supabase bearer tokens");
assert.match(client, /REFRESH_TOKEN_KEY/, "Android client must persist the refresh token");
assert.match(client, /id="profile-form"/, "Account page must expose profile editing");
assert.match(client, /id="avatar-form"/, "Account page must expose private avatar uploads");
assert.match(client, /id="password-form"/, "Account page must expose password changes");
assert.match(client, /requiresEmailVerification/, "Signup must handle the email verification step");


assert.match(api, /rpc\\/list_store_team/, "Team membership must be loaded through the tenant-scoped RPC");
assert.match(api, /rpc\\/set_member_permissions/, "Delegated store permissions must use the guarded RPC");
assert.match(api, /rpc\\/set_store_delegation/, "Store delegation changes must use the guarded RPC");
assert.match(api, /rpc\\/list_store_delivery_members|store_members\\?/, "Delivery assignment must be backed by store membership");
assert.match(api, /color_hex/, "Variant color swatches must be preserved");
assert.match(api, /age_group_code/, "Product age-group classification must be preserved");
assert.match(api, /low_stock_threshold/, "Product low-stock threshold must be preserved");
assert.match(api, /rpc\\/get_store_inventory/, "Inventory reconciliation must query the live inventory RPC");
assert.match(api, /rpc\\/get_store_low_stock/, "Low-stock alerts must query the live inventory RPC");

assert.match(client, /id="product-edit-form"/, "Seller product editing form must be available");
assert.match(client, /id="team-member-form"/, "Store team invitation form must be available");
assert.match(client, /id="product-review-form"/, "Verified order review form must be available");
assert.match(client, /state.route === "shipments"/, "Delivery workspace must be available");
assert.match(client, /data-action="shipment-status"/, "Delivery staff must be able to update assigned shipment status");

console.log("KMSVN API and Android client contract checks passed.");

import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const app = await readFile("www/app.js", "utf8");
const api = await readFile("supabase/functions/souqstyle-api/index.ts", "utf8");
const avatarMigration = await readFile(
  "supabase/kmsvn-migrations/20261230170000_add_private_profile_avatar_storage_v1.sql",
  "utf8",
);
const teamMigration = await readFile(
  "supabase/kmsvn-migrations/20261230163935_align_store_team_roles_and_assigned_delivery_scope_v1.sql",
  "utf8",
);

assert.ok(
  app.includes("https://kmsvnkjethemjvwtafgp.supabase.co/functions/v1/souqstyle-api"),
  "The Android client must target the selected KMSVN production project and canonical API.",
);
assert.ok(!app.includes("cceszlvajepbwfqfzphj"), "The Android client must not call the retired project.");
assert.ok(app.includes("Authorization = `Bearer ${state.token}`"), "Authenticated API calls must use Supabase bearer JWTs.");
assert.ok(app.includes("REFRESH_TOKEN_KEY") && app.includes('action: "refresh"'), "The client must persist and refresh Supabase sessions.");
assert.ok(app.includes('id="profile-form"') && app.includes('id="avatar-form"') && app.includes('id="password-form"'),
  "The account screen must expose profile, avatar, and password forms.");
assert.ok(app.includes('api("/api/profile"') && app.includes('api("/api/profile/avatar"') && app.includes('api("/api/profile/password"'),
  "The account forms must call the KMSVN profile endpoints.");
assert.ok(app.includes('api("/api/payments"') && app.includes('api("/api/returns"'),
  "Payment and return workflows must call their backend endpoints.");
assert.ok(app.includes('api("/api/shipments"') && app.includes('api("/api/team"'),
  "Delivery and team management must call their backend endpoints.");
assert.ok(app.includes('data.action === "signup"') || app.includes('action: "signup"'),
  "The UI must retain the account registration flow.");

assert.ok(api.includes('const BASE = (Deno.env.get("SUPABASE_URL")'), "The API must use the active Supabase project URL.");
assert.ok(api.includes('"/user", "GET", undefined, token'), "The API must verify caller JWTs with Supabase Auth.");
assert.ok(api.includes('"/token?grant_type=password"'), "Password login must use Supabase Auth, not a local password hash.");
assert.ok(api.includes('"/token?grant_type=refresh_token"'), "The API must refresh Supabase Auth sessions.");
assert.ok(api.includes("profiles?id=eq."), "The API must load the target project's profile row.");
assert.ok(api.includes('if (path === "/api/auth")') && api.includes('if (path === "/api/profile")'),
  "Auth and profile routes must be registered.");
for (const path of [
  "/api/admin", "/api/team", "/api/cart", "/api/favorites", "/api/notifications",
  "/api/addresses", "/api/orders", "/api/shipments", "/api/checkout-options",
  "/api/stores", "/api/reviews", "/api/payments", "/api/returns",
  "/api/profile/password", "/api/profile/avatar", "/api/products",
]) {
  assert.ok(api.includes(`path === "${path}"`), `Missing KMSVN API route: ${path}`);
}
assert.ok(api.includes('email === "eng.allessani2027@gmail.com"'),
  "The requested developer email must be matched by the allowlist bootstrap flow.");
assert.ok(api.includes('if (body.action==="setSystemAdmin")') && api.includes('rpc/set_system_admin_role'),
  "System-admin assignment must call the database RPC.");
assert.match(api, /if \(!developer\) return fail\("تعيين مدير النظام متاح لمطور النظام فقط\."/,
  "Only the protected developer profile may assign system administrators.");
assert.ok(api.includes("ctx.profile.is_developer"), "Developer privileges must be read from the protected database profile.");
assert.ok(!/is_developer\s*:\s*true|role\s*:\s*["']admin["']/.test(api),
  "The API must not self-promote a user by writing protected profile fields.");
assert.ok(!/SERVICE_ROLE|service_role|SUPABASE_SECRET_KEY/.test(api),
  "The user-facing API must not embed or use a service-role secret.");
assert.ok(api.includes("currentUser(req)") && api.includes("ctx.token"),
  "Database and Storage operations must use the caller's JWT so RLS stays authoritative.");
assert.ok(api.includes("3 * 1024 * 1024") && api.includes("validImageBytes"),
  "Profile image upload must validate both size and binary signature.");
assert.ok(api.includes('"/object/avatars/"') && api.includes("ctx.auth.id + \"/\""),
  "Avatar objects must be stored under the authenticated user's UUID.");
assert.ok(api.includes("patch.full_name") && api.includes("patch.phone") && api.includes("patch.preferred_lang"),
  "Self-service profile fields must be supported.");
assert.ok(!/patch\.(role|is_developer|is_verified|status|is_deleted)\s*=/.test(api),
  "Profile self-edit must not write protected authorization/account-state fields.");
assert.ok(api.includes('rpc/list_my_store_workspaces') && api.includes('rpc/my_system_permissions'),
  "The app must receive store-scoped and platform-scoped permission sets from KMSVN.");
assert.ok(api.includes("customer_service_manager") && api.includes("delivery_manager"),
  "The API must map customer-service and delivery team roles.");
assert.ok(api.includes("accounts.review") && api.includes("system.admin.full"),
  "Account approvals and system-administrator permissions must be distinguished.");

for (const policy of [
  "avatars_read_owner_or_admin", "avatars_insert_owner",
  "avatars_update_owner", "avatars_delete_owner",
]) {
  assert.ok(avatarMigration.includes(policy), `Missing private avatar policy: ${policy}`);
}
assert.ok(/'avatars',[\s\S]{0,80}false/.test(avatarMigration), "The avatar bucket must be private.");
assert.ok(teamMigration.includes("customer_service_manager") && teamMigration.includes("delivery_staff"),
  "The KMSVN migration must include customer-service and delivery staff roles.");
assert.ok(teamMigration.includes("private.can_view_shipment(sh.id)"),
  "Delivery order access must be limited to assigned shipments.");

console.log("KMSVN production API, account security, team roles, avatar storage, payment and return contracts passed.");

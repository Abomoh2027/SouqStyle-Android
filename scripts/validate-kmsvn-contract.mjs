import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const api = await readFile("supabase/functions/kmsvn-api/index.ts", "utf8");
const app = await readFile("www/app.js", "utf8");
const avatarMigration = await readFile(
  "supabase/kmsvn-migrations/20261230170000_add_private_profile_avatar_storage_v1.sql",
  "utf8",
);
const roleMigration = await readFile(
  "supabase/kmsvn-migrations/20261230163935_align_store_team_roles_and_assigned_delivery_scope_v1.sql",
  "utf8",
);

for (const route of [
  'url.pathname.endsWith("/api/auth")',
  'url.pathname.endsWith("/api/profile")',
  'url.pathname.endsWith("/api/profile/password")',
  'url.pathname.endsWith("/api/profile/avatar")',
]) assert.ok(api.includes(route), `Missing KMSVN API route: ${route}`);

assert.ok(api.includes('"/auth/v1/user"'), "The API must verify the access token with Supabase Auth.");
assert.ok(api.includes('"/auth/v1/token?grant_type=password"'), "Password login must use Supabase Auth.");
assert.ok(api.includes('"/rest/v1/profiles"'), "Profile reads and updates must use the KMSVN profiles table.");
assert.ok(api.includes('"/storage/v1/object/avatars/"'), "Avatar upload must use the private avatars bucket.");
assert.ok(api.includes("session.user.id + \"/\""), "Avatar paths must be scoped to the signed-in user.");
assert.ok(api.includes("3 * 1024 * 1024"), "Avatar upload size must be capped at 3 MiB.");
assert.ok(api.includes("validJpeg") && api.includes("validPng") && api.includes("validWebp"), "Avatar uploads must validate file signatures.");
assert.ok(api.includes('profile.is_developer === true'), "Developer state must come from the protected database profile.");
assert.ok(!api.includes("cceszlvajepbwfqfzphj"), "KMSVN API must not be coupled to the previous project.");
assert.ok(!/patch\.is_developer|patch\.role|patch\.status|patch\.is_verified/.test(api), "Profile self-edit must not accept protected authorization fields.");

for (const policy of [
  "avatars_read_owner_or_admin",
  "avatars_insert_owner",
  "avatars_update_owner",
  "avatars_delete_owner",
]) assert.ok(avatarMigration.includes(policy), `Missing avatar storage policy: ${policy}`);
assert.ok(/'avatars',[\s\S]{0,80}false/.test(avatarMigration), "Avatar bucket must remain private.");
assert.ok(roleMigration.includes("customer_service_manager") && roleMigration.includes("delivery_staff"), "Customer service and delivery roles must be present.");
assert.ok(roleMigration.includes("private.can_view_shipment(sh.id)"), "Delivery order access must be scoped to assigned shipments.");

// The standalone APK must stay on the old API until the KMSVN route contract
// is fully implemented and verified. This guard prevents an accidental
// partial cutover that would break carts, orders and store management.
assert.ok(app.includes("https://cceszlvajepbwfqfzphj.supabase.co/functions/v1/anqah-api"),
  "The client API base changed before the full KMSVN API migration was completed.");

console.log("KMSVN API contract checks passed (auth/profile/avatar/team permissions); Android cutover remains intentionally gated.");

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
const developerMigration = await readFile(
  "supabase/kmsvn-migrations/20261230171500_secure_allowlisted_developer_bootstrap_and_email_confirmation_v1.sql",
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
assert.ok(app.includes('data-action="resend-confirmation"') && app.includes('action === "resend-confirmation"'),
  "The email verification dialog must let users request a new confirmation email.");
assert.ok(app.includes('id="signup-password" name="password" type="password" minlength="10"')
  && app.includes('id="signup-confirm-password" name="confirmPassword" type="password" minlength="10"'),
  "Signup password fields must match the server's 10-character minimum.");
assert.ok(app.includes('const form = field.closest("#login-form, #signup-form")'),
  "Typing in the login/register form must not rebuild or hide the active dialog.");
assert.ok(app.includes('if (feedback && !feedback.hidden) { feedback.hidden = true; feedback.textContent = ""; }'),
  "Typing should only clear validation feedback, preserving entered account details.");

assert.ok(api.includes('const BASE = (Deno.env.get("SUPABASE_URL")'), "The API must use the active Supabase project URL.");
assert.ok(api.includes('"/user", "GET", undefined, token'), "The API must verify caller JWTs with Supabase Auth.");
assert.ok(api.includes('"/token?grant_type=password"'), "Password login must use Supabase Auth, not a local password hash.");
assert.ok(api.includes('"/token?grant_type=refresh_token"'), "The API must refresh Supabase Auth sessions.");
assert.ok(api.includes('if (action === "resend")') && api.includes('authFetch("/resend","POST",{type:"signup",email})'),
  "The KMSVN Auth API must support privacy-preserving signup confirmation resends.");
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
assert.ok(api.includes("password.length < 10"), "KMSVN Auth signup must enforce the same minimum password length as the UI.");
assert.ok(api.includes("بعد تأكيده ستُفعّل صلاحيات المطوّر تلقائياً"),
  "The allowlisted developer signup response must explain email-confirmation activation.");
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
assert.ok(api.includes('previousPath.startsWith(ctx.auth.id + "/")')
  && api.includes('previousPath.split("/").length === 2')
  && api.includes('"DELETE"'),
  "Replacing a profile avatar must only clean up the previous file in the same user's folder.");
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
assert.ok(developerMigration.includes("'eng.allessani2027@gmail.com'")
  && developerMigration.includes("NEW.email_confirmed_at IS NOT NULL")
  && developerMigration.includes("DROP TRIGGER IF EXISTS trg_auto_confirm_email"),
  "Developer bootstrap must require verified Auth email and remove global auto-confirm.");
assert.ok(developerMigration.includes("is_developer=true")
  && developerMigration.includes("status='active'"),
  "Only the verified allowlisted Auth identity may receive active developer flags.");

console.log("KMSVN production API, account security, team roles, avatar storage, payment and return contracts passed.");

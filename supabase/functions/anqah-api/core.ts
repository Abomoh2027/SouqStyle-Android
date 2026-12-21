// Shared helpers: JSON/CORS, sessions, permissions, catalog mapping, audit and notifications.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { eq, and, inArray, sql } from "npm:drizzle-orm@0.45.2";
import { db } from "./db.ts";
import * as s from "./schema.ts";

export const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, x-anqah-token, authorization, apikey, x-client-info",
  "Access-Control-Max-Age": "86400",
};

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export function fail(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export async function readBody(req: Request): Promise<any> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}

export const FALLBACK_IMG = "https://images.pexels.com/photos/13343424/pexels-photo-13343424.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940";

export const DEMO_EMAILS: Record<string, string> = {
  demo: "demo@anqah.store",
  demoSeller: "merchant@anqah.store",
  demoAdmin: "admin@anqah.store",
  demoDeveloper: "developer@anqah.store",
};

export const STAFF_ROLES = ["sales_manager", "sales_employee", "marketing_manager", "marketing_employee"];
export const WORKSPACE_CODES = [
  "workspace.view", "products.view", "products.manage", "orders.view", "orders.manage",
  "inventory.view", "inventory.manage", "offers.view", "offers.manage", "reports.view", "settings.manage", "team.manage",
];
export const PLATFORM_CODES = [
  "platform.users.manage", "platform.roles.manage", "platform.merchants.approve",
  "platform.commissions.view", "platform.commissions.settle",
  "platform.settings.manage", "platform.audit.view", "platform.support.manage",
  "platform.inventory.view", "platform.inventory.manage",
  "platform.offers.view", "platform.offers.manage", "platform.orders.manage",
  "stores.view_all", "orders.view_all", "products.moderate",
];
export const ALL_CODES = [...WORKSPACE_CODES, ...PLATFORM_CODES];

function globalWorkspaceCodesFor(grants: Set<string>): string[] {
  const codes = new Set<string>();
  const has = (...items: string[]) => items.some((item) => grants.has(item));
  if (has("orders.view_all", "platform.orders.manage")) codes.add("orders.view");
  if (grants.has("platform.orders.manage")) codes.add("orders.manage");
  if (grants.has("products.moderate")) {
    codes.add("products.view");
    codes.add("products.manage");
  }
  if (has("platform.offers.view", "platform.offers.manage")) codes.add("offers.view");
  if (grants.has("platform.offers.manage")) codes.add("offers.manage");
  if (has("platform.inventory.view", "platform.inventory.manage")) codes.add("inventory.view");
  if (grants.has("platform.inventory.manage")) codes.add("inventory.manage");
  if (grants.has("platform.commissions.view")) codes.add("reports.view");
  if (grants.has("platform.users.manage")) codes.add("team.manage");
  if (grants.has("platform.settings.manage")) codes.add("settings.manage");
  if (has("stores.view_all", "platform.merchants.approve", "orders.view_all",
          "platform.orders.manage", "platform.commissions.view", "platform.users.manage",
          "platform.inventory.view", "platform.inventory.manage",
          "platform.offers.view", "platform.offers.manage")) {
    codes.add("workspace.view");
  }
  return [...codes];
}
export const ORDER_STATUS_IDS = ["awaiting_confirmation", "confirmed", "preparing", "shipped", "delivered", "cancelled"];
export const ORDER_LABELS: Record<string, string> = {
  awaiting_confirmation: "قيد الانتظار", confirmed: "تم التأكيد", preparing: "جارٍ التجهيز",
  shipped: "تم الشحن", delivered: "تم التوصيل", cancelled: "ملغي",
};
export const FREE_SHIPPING_DEFAULT = 8000;
export const SHIPPING_FEE_DEFAULT = 1500;

const SLUG_TO_MAIN: Record<string, string> = {
  "women-dresses": "clothes", "abayas": "clothes", "abayas-coats": "clothes", "women-tops": "clothes",
  "women-sets": "clothes", "women-special": "clothes", "women-skirts": "clothes", "women-robes": "clothes",
  "women-pajamas": "clothes", "women": "clothes", "women-knitwear": "clothes", "men-shirts": "clothes",
  "men-trousers": "clothes", "men-jackets": "clothes", "men-coats": "clothes", "men-knitwear": "clothes",
  "men-pajamas": "clothes", "men-shawls": "clothes", "men-underwear": "clothes", "traditional-clothing": "clothes",
  "girls-clothing": "clothes", "boys-clothing": "clothes", "children": "clothes", "newborn-clothing": "clothes",
  "men": "clothes",
  "shoes": "shoes", "women-shoes": "shoes", "men-shoes": "shoes", "boys-shoes": "shoes", "girls-shoes": "shoes", "slippers": "shoes",
  "bags": "bags", "handbags": "bags", "shoulder-bags": "bags", "backpacks": "bags", "belt-bags": "bags", "travel-bags": "bags", "suitcases": "bags",
  "bag-deals": "bags", "women-wallets": "bags",
  "health-beauty": "cosmetics", "perfumes": "cosmetics", "makeup": "cosmetics", "skincare": "cosmetics", "haircare": "cosmetics",
  "accessories": "accessories", "accessory-watches": "accessories", "watches": "accessories", "jewelry": "accessories",
  "home-furnishings": "furnishings", "bedding": "furnishings", "bed-linen": "furnishings", "curtains": "furnishings",
  "rugs-carpets": "furnishings", "furniture": "furnishings", "sofas": "furnishings", "mattresses": "furnishings",
  "home-kitchen": "home", "kitchen-tools": "home", "kitchenware": "home", "tableware": "home",
  "home-decor": "home", "household": "home", "cleaning-supplies": "home", "storage-organization": "home",
};
const DEFAULT_SLUG: Record<string, string> = {
  clothes: "women-dresses", shoes: "shoes", bags: "handbags", furnishings: "home-furnishings",
  home: "home-kitchen", cosmetics: "health-beauty", accessories: "accessories",
};

export function mainCategoryOfSlug(slug?: string | null): string {
  if (!slug) return "clothes";
  return SLUG_TO_MAIN[slug] || "clothes";
}
export function slugsForMain(id: string): string[] {
  return Object.entries(SLUG_TO_MAIN).filter(([, v]) => v === id).map(([k]) => k);
}
export function defaultSlugForMain(id: string): string {
  return DEFAULT_SLUG[id] || "women-dresses";
}

export const isDeveloper = (u: any) => u?.isDeveloper === true;
export const isAdmin = (u: any) => !isDeveloper(u) && (u?.role === "admin" || u?.role === "system_admin");
export const isPlatform = (u: any) => isDeveloper(u) || isAdmin(u);

async function registeredDeveloper(user: any): Promise<boolean> {
  if (user?.isDeveloper === true) return true;
  if (typeof user?.isDeveloper === "boolean") return user.isDeveloper;
  if (!user?.id) return false;
  try {
    const result: any = await db.execute(sql`
      select exists(
        select 1 from private.developer_accounts d where d.user_id = ${user.id}::uuid
      ) as is_developer
    `);
    const rows = result?.rows ?? result;
    return !!rows?.[0]?.is_developer;
  } catch (error) {
    // Fail closed for privileged access when the registry cannot be checked.
    console.error("developer registry check failed", error);
    return false;
  }
}

/* ---------------- passwords (PBKDF2-SHA256 + per-user salt) ----------------
 * Stored format:  pbkdf2$<iterations>$<salt b64>$<hash b64>
 * Legacy format:  64 hex chars (unsalted SHA-256 with static prefix) — still accepted at login,
 * then transparently upgraded to the new format after a successful sign-in.            */
const PBKDF2_ITERATIONS = 310_000;
const enc = new TextEncoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function pbkdf2(pw: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function legacyHashPassword(pw: string): string {
  return createHash("sha256").update("anqah::" + pw).digest("hex");
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(pw, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${b64(salt)}$${b64(hash)}`;
}

export async function verifyPassword(pw: string, stored: string | null | undefined): Promise<{ ok: boolean; needsUpgrade: boolean }> {
  if (!stored) return { ok: false, needsUpgrade: false };
  if (stored.startsWith("pbkdf2$")) {
    const [, itStr, saltB64, hashB64] = stored.split("$");
    const iterations = Number(itStr);
    if (!iterations || !saltB64 || !hashB64) return { ok: false, needsUpgrade: false };
    const calc = await pbkdf2(pw, unb64(saltB64), iterations);
    return { ok: timingSafeEqual(calc, unb64(hashB64)), needsUpgrade: iterations < PBKDF2_ITERATIONS };
  }
  // legacy SHA-256
  const ok = timingSafeEqual(enc.encode(legacyHashPassword(pw)), enc.encode(stored));
  return { ok, needsUpgrade: ok };
}

/* Spent on unknown e-mails so response time does not reveal which accounts exist. */
export async function dummyPasswordWork(pw: string): Promise<void> {
  await pbkdf2(pw, new Uint8Array(16), PBKDF2_ITERATIONS);
}

/* ---------------- login throttling (table: public.app_login_attempts) ---------------- */
const LOGIN_WINDOW_MIN = 15;
export const LOGIN_LIMIT_PER_EMAIL = 5;
export const LOGIN_LIMIT_PER_IP = 30;

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for") || "";
  return (req.headers.get("cf-connecting-ip") || xff.split(",")[0] || "unknown").trim().slice(0, 64);
}

/** Returns seconds to wait (0 = allowed). Fails open if the table is unavailable. */
export async function loginRetryAfter(key: string, limit: number): Promise<number> {
  try {
    const rows: any = await db.execute(sql`
      select fails, extract(epoch from (window_start + (${LOGIN_WINDOW_MIN} || ' minutes')::interval - now()))::int as wait
      from public.app_login_attempts where key = ${key}`);
    const r = (rows.rows ?? rows)[0];
    if (r && r.fails >= limit && r.wait > 0) return r.wait;
  } catch (e) { console.error("loginRetryAfter", e); }
  return 0;
}

export async function recordLoginFailure(key: string): Promise<void> {
  try {
    await db.execute(sql`
      insert into public.app_login_attempts (key, fails, window_start) values (${key}, 1, now())
      on conflict (key) do update set
        fails = case when public.app_login_attempts.window_start < now() - (${LOGIN_WINDOW_MIN} || ' minutes')::interval
                     then 1 else public.app_login_attempts.fails + 1 end,
        window_start = case when public.app_login_attempts.window_start < now() - (${LOGIN_WINDOW_MIN} || ' minutes')::interval
                     then now() else public.app_login_attempts.window_start end`);
  } catch (e) { console.error("recordLoginFailure", e); }
}

export async function clearLoginFailures(key: string): Promise<void> {
  try { await db.execute(sql`delete from public.app_login_attempts where key = ${key}`); }
  catch (e) { console.error("clearLoginFailures", e); }
}

/* ---------------- sessions ---------------- */
export function tokenOf(req: Request): string {
  const raw = req.headers.get("x-anqah-token") || req.headers.get("authorization") || "";
  return raw.replace(/^Bearer\s+/i, "").trim();
}

function sessionTokenHash(token: string): string {
  return "sha256:" + createHash("sha256").update(token, "utf8").digest("hex");
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 86400000);
  // Only store a one-way hash of the 256-bit random bearer token.
  await db.insert(s.appSessions).values({ userId, token: sessionTokenHash(token), expiresAt });
  await db.update(s.profiles).set({ lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(s.profiles.id, userId));
  return token;
}

export async function destroySession(token: string): Promise<void> {
  if (!token) return;
  const hashedToken = sessionTokenHash(token);
  // Delete both forms during the compatibility window for sessions created by older releases.
  await db.delete(s.appSessions).where(eq(s.appSessions.token, hashedToken));
  await db.delete(s.appSessions).where(eq(s.appSessions.token, token));
}

export async function currentUser(req: Request): Promise<any | null> {
  const token = tokenOf(req);
  if (!token) return null;

  const hashedToken = sessionTokenHash(token);
  let rows = await db
    .select({ sessionId: s.appSessions.id, storedToken: s.appSessions.token, user: s.profiles, expiresAt: s.appSessions.expiresAt })
    .from(s.appSessions)
    .innerJoin(s.profiles, eq(s.appSessions.userId, s.profiles.id))
    .where(eq(s.appSessions.token, hashedToken))
    .limit(1);

  if (!rows.length) {
    // Backward-compatible lookup for sessions issued before token hashing was deployed.
    rows = await db
      .select({ sessionId: s.appSessions.id, storedToken: s.appSessions.token, user: s.profiles, expiresAt: s.appSessions.expiresAt })
      .from(s.appSessions)
      .innerJoin(s.profiles, eq(s.appSessions.userId, s.profiles.id))
      .where(eq(s.appSessions.token, token))
      .limit(1);

    // Upgrade a valid legacy session in place without changing the token held by its device.
    if (rows.length) {
      await db.update(s.appSessions)
        .set({ token: hashedToken })
        .where(and(eq(s.appSessions.id, rows[0].sessionId), eq(s.appSessions.token, token)));
    }
  }

  const row = rows[0];
  if (!row || new Date(row.expiresAt) <= new Date()) return null;
  if (row.user.accountStatus === "suspended" || row.user.accountStatus === "deleted") return null;
  const isDeveloperAccount = await registeredDeveloper(row.user);
  return { ...row.user, isDeveloper: isDeveloperAccount };
}

/* ---------------- permissions (inheritance) ---------------- */
export async function getPermissions(user: any) {
  const developer = await registeredDeveloper(user);
  if (developer) user.isDeveloper = true;
  const byWorkspace: Record<string, string[]> = {};
  // Match the database permission helper: store permissions are effective only
  // while both the membership and the owning store are active.
  const memberships = await db
    .select({
      id: s.workspaceMembers.id,
      workspaceId: s.workspaceMembers.workspaceId,
      memberRole: s.workspaceMembers.memberRole,
    })
    .from(s.workspaceMembers)
    .innerJoin(s.workspaces, eq(s.workspaces.id, s.workspaceMembers.workspaceId))
    .where(and(
      eq(s.workspaceMembers.userId, user.id),
      eq(s.workspaceMembers.status, "active"),
      eq(s.workspaces.workspaceType, "store"),
      eq(s.workspaces.status, "active"),
    ));
  const mems = memberships.map((m) => ({ id: m.id, workspaceId: m.workspaceId, memberRole: m.memberRole }));

  // Workspace membership remains the source of store-scoped permissions,
  // even when the same account also has a platform role.
  for (const m of memberships) {
    let codes: string[];
    if (m.memberRole === "owner") {
      codes = [...WORKSPACE_CODES];
    } else {
      const base = await db.select().from(s.workspaceRolePermissions)
        .where(eq(s.workspaceRolePermissions.memberRole, m.memberRole));
      codes = base.map((b) => b.permissionCode);
      const overrides = await db.select().from(s.workspaceMemberPermissions)
        .where(eq(s.workspaceMemberPermissions.membershipId, m.id));
      for (const o of overrides) {
        if (o.allowed && !codes.includes(o.permissionCode)) codes.push(o.permissionCode);
        if (!o.allowed) codes = codes.filter((c) => c !== o.permissionCode);
      }
    }
    byWorkspace[m.workspaceId] = codes;
  }

  if (developer || isDeveloper(user)) {
    return {
      all: [...ALL_CODES],
      byWorkspace,
      memberships: mems,
      globalWorkspaceCodes: [...WORKSPACE_CODES],
      isDeveloper: true,
    };
  }

  if (isPlatform(user)) {
    const rows = await db.select().from(s.platformPermissionGrants)
      .where(and(
        eq(s.platformPermissionGrants.userId, user.id),
        eq(s.platformPermissionGrants.allowed, true),
      ));
    const grants = new Set(rows.map((r) => r.permissionCode));
    const globalWorkspaceCodes = globalWorkspaceCodesFor(grants);
    const all = [...new Set([...grants, ...globalWorkspaceCodes])];
    return { all, byWorkspace, memberships: mems, globalWorkspaceCodes, isDeveloper: false };
  }

  const all = [...new Set(Object.values(byWorkspace).flat())];
  return { all, byWorkspace, memberships: mems, globalWorkspaceCodes: [], isDeveloper: false };
}

export function hasPerm(perms: any, code: string, workspaceId?: string | null): boolean {
  if (!perms) return false;
  if (perms.isDeveloper) return true;
  if (workspaceId && perms.byWorkspace?.[workspaceId]?.includes(code)) return true;
  if (workspaceId && perms.globalWorkspaceCodes?.includes(code)) return true;
  if (!workspaceId && (perms.all || []).includes(code)) return true;
  if (workspaceId && (perms.all || []).includes(code) && PLATFORM_CODES.includes(code)) return true;
  return false;
}


/* ---------------- private review media storage ---------------- */
const REVIEW_MEDIA_BUCKET = "review-media";
const REVIEW_IMAGE_MAX_BYTES = 1_572_864;
const REVIEW_IMAGE_MAX_COUNT = 3;

function supabaseStorageConfig(): { base: string; key: string } {
  const base = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!key) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
      key = typeof keys?.default === "string" ? keys.default : "";
    } catch {
      key = "";
    }
  }
  if (!base || !key) throw new Error("إعدادات التخزين الآمن غير متاحة على الخادم.");
  return { base, key };
}

function validReviewImagePath(path: unknown): path is string {
  return typeof path === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i.test(path);
}

function storageHeaders(key: string): Record<string, string> {
  return { apikey: key, Authorization: `Bearer ${key}` };
}


const PRODUCT_MEDIA_BUCKET = "product-media";
const PRODUCT_IMAGE_MAX_BYTES = 1_258_291;
const PRODUCT_IMAGE_MAX_COUNT = 3;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function uploadProductImages(
  workspaceId: string,
  userId: string,
  input: unknown,
): Promise<Array<{ path: string; url: string }>> {
  if (input == null) return [];
  if (!Array.isArray(input)) throw new Error("صيغة صور المنتج غير صحيحة.");
  if (input.length > PRODUCT_IMAGE_MAX_COUNT) throw new Error("يمكن إضافة ثلاث صور كحد أقصى لكل منتج.");
  if (!input.length) return [];
  if (!UUID_PATTERN.test(workspaceId) || !UUID_PATTERN.test(userId)) {
    throw new Error("تعذر التحقق من المتجر أو حساب صاحب الصورة.");
  }

  const { base, key } = supabaseStorageConfig();
  const uploaded: Array<{ path: string; url: string }> = [];
  let totalBytes = 0;

  try {
    for (const item of input) {
      if (typeof item !== "string" || item.length > 1_800_000) {
        throw new Error("حجم الصورة أو بياناتها أكبر من الحد المسموح.");
      }
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(item);
      if (!match) throw new Error("استخدم صور JPG أو PNG أو WebP فقط.");
      const mime = match[1];
      const bytes = Uint8Array.from(atob(match[2]), (ch) => ch.charCodeAt(0));
      if (!bytes.length || bytes.length > PRODUCT_IMAGE_MAX_BYTES) {
        throw new Error("يجب ألا يتجاوز حجم الصورة الواحدة 1.2 ميغابايت بعد الضغط.");
      }
      totalBytes += bytes.length;
      if (totalBytes > PRODUCT_IMAGE_MAX_BYTES * PRODUCT_IMAGE_MAX_COUNT) {
        throw new Error("إجمالي حجم صور المنتج يتجاوز الحد المسموح.");
      }

      const isJpeg = mime === "image/jpeg" && bytes.length >= 3 &&
        bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      const isPng = mime === "image/png" && bytes.length >= 8 &&
        [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
      const isWebp = mime === "image/webp" && bytes.length >= 12 &&
        String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
      if (!isJpeg && !isPng && !isWebp) throw new Error("محتوى الصورة لا يطابق نوع الملف.");

      const extension = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp";
      const path = workspaceId + "/" + userId + "/" + randomUUID() + "." + extension;
      const encodedPath = path.split("/").map(encodeURIComponent).join("/");
      const response = await fetch(base + "/storage/v1/object/" + PRODUCT_MEDIA_BUCKET + "/" + encodedPath, {
        method: "POST",
        headers: {
          ...storageHeaders(key),
          "Content-Type": mime,
          "Cache-Control": "3600",
          "x-upsert": "false",
        },
        body: bytes,
      });
      if (!response.ok) {
        const detail = (await response.text().catch(() => "")).slice(0, 240);
        console.error("product image upload failed", response.status, detail);
        throw new Error("تعذر رفع صورة المنتج إلى التخزين. تحقق من الاتصال ثم أعد المحاولة.");
      }

      uploaded.push({
        path,
        url: base + "/storage/v1/object/public/" + PRODUCT_MEDIA_BUCKET + "/" + encodedPath,
      });
    }
    return uploaded;
  } catch (error) {
    await deleteProductMediaPaths(uploaded.map((item) => item.path));
    throw error;
  }
}

export async function deleteProductMediaPaths(input: unknown): Promise<void> {
  const paths = Array.isArray(input)
    ? input.filter((path): path is string =>
      typeof path === "string" &&
      /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(path)
    )
    : [];
  if (!paths.length) return;
  try {
    const { base, key } = supabaseStorageConfig();
    const response = await fetch(base + "/storage/v1/object/" + PRODUCT_MEDIA_BUCKET, {
      method: "DELETE",
      headers: { ...storageHeaders(key), "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [...new Set(paths)] }),
    });
    if (!response.ok) {
      console.warn("product image cleanup failed", response.status, (await response.text().catch(() => "")).slice(0, 200));
    }
  } catch (error) {
    console.warn("product image cleanup unavailable", error);
  }
}

export async function uploadReviewImages(userId: string, reviewId: string, input: unknown): Promise<string[]> {
  if (input == null) return [];
  if (!Array.isArray(input)) throw new Error("صيغة صور التقييم غير صحيحة.");
  if (input.length > REVIEW_IMAGE_MAX_COUNT) throw new Error("يمكن إرفاق ثلاث صور كحد أقصى لكل تقييم.");
  if (!input.length) return [];
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^[0-9a-f-]{36}$/i.test(reviewId)) {
    throw new Error("معرّف حساب أو تقييم غير صحيح.");
  }

  const { base, key } = supabaseStorageConfig();
  const uploaded: string[] = [];
  let totalBytes = 0;
  try {
    for (const item of input) {
      if (typeof item !== "string" || item.length > 2_200_000) {
        throw new Error("حجم الصورة أو صيغة بياناتها أكبر من المسموح.");
      }
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(item);
      if (!match) throw new Error("استخدم صور JPG أو PNG أو WebP فقط.");
      const mime = match[1];
      const bytes = Uint8Array.from(atob(match[2]), (ch) => ch.charCodeAt(0));
      if (!bytes.length || bytes.length > REVIEW_IMAGE_MAX_BYTES) {
        throw new Error("يجب ألا يتجاوز حجم الصورة الواحدة 1.5 ميغابايت بعد الضغط.");
      }
      totalBytes += bytes.length;
      if (totalBytes > REVIEW_IMAGE_MAX_BYTES * REVIEW_IMAGE_MAX_COUNT) {
        throw new Error("إجمالي حجم صور التقييم يتجاوز الحد المسموح.");
      }

      const isJpeg = mime === "image/jpeg" && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      const isPng = mime === "image/png" && bytes.length >= 8 &&
        [137,80,78,71,13,10,26,10].every((v, i) => bytes[i] === v);
      const isWebp = mime === "image/webp" && bytes.length >= 12 &&
        String.fromCharCode(...bytes.slice(0,4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
      if (!isJpeg && !isPng && !isWebp) throw new Error("محتوى الصورة لا يطابق نوع الملف.");

      const extension = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp";
      const path = `${userId}/${reviewId}/${randomUUID()}.${extension}`;
      const response = await fetch(`${base}/storage/v1/object/${REVIEW_MEDIA_BUCKET}/${path}`, {
        method: "POST",
        headers: {
          ...storageHeaders(key),
          "Content-Type": mime,
          "Cache-Control": "3600",
          "x-upsert": "false",
        },
        body: bytes,
      });
      if (!response.ok) {
        const message = (await response.text().catch(() => "")).slice(0, 300);
        throw new Error(`تعذر رفع صورة التقييم إلى التخزين الآمن. ${message}`);
      }
      uploaded.push(path);
    }
    return uploaded;
  } catch (error) {
    if (uploaded.length) await deleteReviewImagePaths(uploaded);
    throw error;
  }
}

/** Returns one URL per input path, preserving order; inaccessible paths become empty strings. */
export async function signReviewImagePaths(input: unknown): Promise<string[]> {
  const paths = Array.isArray(input) ? input : [];
  const output = new Array<string>(paths.length).fill("");
  const candidates = paths
    .map((path, index) => ({ path, index }))
    .filter((entry) => validReviewImagePath(entry.path))
    .slice(0, 600);
  if (!candidates.length) return output;

  let config: { base: string; key: string };
  try { config = supabaseStorageConfig(); }
  catch (error) { console.error("review image signing config unavailable", error); return output; }

  for (let offset = 0; offset < candidates.length; offset += 8) {
    const batch = candidates.slice(offset, offset + 8);
    await Promise.all(batch.map(async ({ path, index }) => {
      try {
        const encodedPath = path.split("/").map(encodeURIComponent).join("/");
        const response = await fetch(`${config.base}/storage/v1/object/sign/${REVIEW_MEDIA_BUCKET}/${encodedPath}`, {
          method: "POST",
          headers: { ...storageHeaders(config.key), "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: 3600 }),
        });
        if (!response.ok) {
          console.warn("review image signing failed", response.status);
          return;
        }
        const data = await response.json();
        const signed = data?.signedURL || data?.signedUrl || data?.signed_url || "";
        if (!signed || typeof signed !== "string") return;
        output[index] = /^https?:\/\//i.test(signed)
          ? signed
          : signed.startsWith("/storage/v1/")
            ? `${config.base}${signed}`
            : signed.startsWith("/object/")
              ? `${config.base}/storage/v1${signed}`
              : `${config.base}/storage/v1/${signed.replace(/^\/+/, "")}`;
      } catch (error) {
        console.warn("review image signing error", error);
      }
    }));
  }
  return output;
}

export async function deleteReviewImagePaths(input: unknown): Promise<void> {
  const paths = Array.isArray(input) ? input.filter(validReviewImagePath) : [];
  if (!paths.length) return;
  try {
    const { base, key } = supabaseStorageConfig();
    const response = await fetch(`${base}/storage/v1/object/${REVIEW_MEDIA_BUCKET}`, {
      method: "DELETE",
      headers: { ...storageHeaders(key), "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [...new Set(paths)] }),
    });
    if (!response.ok) console.warn("review image cleanup failed", response.status, (await response.text().catch(() => "")).slice(0, 200));
  } catch (error) {
    console.warn("review image cleanup unavailable", error);
  }
}

/* ---------------- audit & notifications ---------------- */
export async function audit(
  actorUserId: string | null,
  action: string,
  targetType?: string | null,
  targetId?: string | null,
  details?: unknown,
  workspaceId?: string | null,
): Promise<void> {
  try {
    await db.execute(sql`insert into audit_log(actor_user_id, workspace_id, action, target_type, target_id, details)
      values (${actorUserId}, ${workspaceId ?? null}, ${action}, ${targetType ?? null}, ${targetId ?? null},
      ${details ? JSON.stringify(details) : null}::jsonb)`);
  } catch (e) {
    console.error("audit failed", e);
  }
}

export async function notify(userId: string, type: string, titleAr: string, bodyAr: string, targetType?: string, targetId?: string): Promise<void> {
  try {
    await db.insert(s.notifications).values({ userId, type, titleAr, bodyAr, targetType: targetType ?? null, targetId: targetId ?? null });
  } catch (e) {
    console.error("notify failed", e);
  }
}

/* ---------------- settings & trial ---------------- */
export function trialInfo(w: any) {
  const startValue = w?.trialStartsAt || w?.trialStartedAt || null;
  const start = startValue ? new Date(startValue) : null;
  const end = w?.trialEndsAt ? new Date(w.trialEndsAt) : null;
  const now = new Date();
  const validStart = !!start && !Number.isNaN(start.getTime());
  const validEnd = !!end && !Number.isNaN(end.getTime());
  const inTrial = validStart && validEnd &&
    start!.getTime() <= now.getTime() &&
    end!.getTime() > now.getTime() &&
    end!.getTime() > start!.getTime();
  const daysLeft = validEnd ? Math.max(0, Math.ceil((end!.getTime() - now.getTime()) / 86400000)) : null;
  return { inTrial, trialStartsAt: start, trialEndsAt: end, daysLeft, percent: Number(w?.commissionPercent ?? 1) };
}

export async function settingsMap(): Promise<Record<string, any>> {
  const rows = await db.select().from(s.storeSettings);
  const m: Record<string, any> = {};
  rows.forEach((r) => { m[r.key] = r.value; });
  return m;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const ex = await db.select().from(s.storeSettings).where(eq(s.storeSettings.key, key)).limit(1);
  if (ex.length) await db.update(s.storeSettings).set({ value: value as any, updatedAt: new Date() }).where(eq(s.storeSettings.key, key));
  else await db.insert(s.storeSettings).values({ key, value: value as any });
}

export async function getSetting(key: string, fallback: number): Promise<number> {
  try {
    const [r] = await db.select().from(s.storeSettings).where(eq(s.storeSettings.key, key)).limit(1);
    const v: any = r?.value;
    const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
    return isNaN(n) ? fallback : n;
  } catch {
    return fallback;
  }
}

/* ---------------- Supabase Auth (admin) + profiles ---------------- */
function sbBase(): string { return Deno.env.get("SUPABASE_URL") || ""; }
function sbKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    return typeof keys?.default === "string" ? keys.default : "";
  } catch {
    return "";
  }
}

export async function createSupabaseAuthUser(email: string, password: string, name: string): Promise<string | null> {
  const base = sbBase(); const key = sbKey();
  if (!base || !key) return null;
  try {
    const res = await fetch(`${base}/auth/v1/admin/users`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { display_name: name } }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.id || null;
  } catch {
    return null;
  }
}

export async function updateSupabaseAuthPassword(userId: string, password: string): Promise<void> {
  const base = sbBase(); const key = sbKey();
  if (!base || !key) return;
  try {
    await fetch(`${base}/auth/v1/admin/users/${userId}`, {
      method: "PUT",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
  } catch (e) {
    console.error("auth password sync failed", e);
  }
}

export async function createProfile(input: {
  name: string; email: string; password: string; phone?: string; role: string; accountType: string;
  accountStatus?: string; avatarColor?: string; primaryWorkspaceId?: string | null; createdBy?: string | null;
}) {
  const authId = await createSupabaseAuthUser(input.email, input.password, input.name);
  const id = authId || randomUUID();
  const values = {
    id,
    displayName: input.name,
    email: input.email.toLowerCase(),
    phone: input.phone || null,
    role: input.role,
    accountType: input.accountType,
    accountStatus: input.accountStatus || "active",
    isVerified: true,
    passwordHash: await hashPassword(input.password),
    avatarColor: input.avatarColor || "#9D2C4A",
    primaryWorkspaceId: input.primaryWorkspaceId || null,
    createdBy: input.createdBy || null,
    approvedAt: new Date(),
    approvedBy: input.createdBy || null,
  };
  // An auth trigger may already have created an empty profile row — upsert fills it.
  const [row] = await db.insert(s.profiles).values(values)
    .onConflictDoUpdate({ target: s.profiles.id, set: { ...values, updatedAt: new Date() } })
    .returning();
  return row;
}

export async function publicUser(u: any, perms?: any) {
  let storeName = "";
  let memberRole: string | null = null;
  const wsId = u.primaryWorkspaceId || perms?.memberships?.[0]?.workspaceId || null;
  if (wsId) {
    const [w] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, wsId)).limit(1);
    if (w) storeName = w.name;
  }
  const mem = perms?.memberships?.find((m: any) => m.workspaceId === wsId);
  if (mem) memberRole = mem.memberRole;
  const developer = isDeveloper(u) || perms?.isDeveloper === true;
  return {
    id: u.id,
    name: u.displayName || "مستخدم",
    email: u.email || "",
    phone: u.phone || "",
    role: developer ? "developer" : u.role,
    isDeveloper: developer,
    accountType: developer ? "platform" : u.accountType,
    accountStatus: u.accountStatus,
    storeName,
    avatarColor: u.avatarColor || "#9D2C4A",
    primaryWorkspaceId: u.primaryWorkspaceId || wsId || "",
    memberRole,
    permissions: perms?.all || [],
    mustChangePassword: !!u.mustChangePassword,
  };
}

/* ---------------- catalog mapping ---------------- */
export function mapProduct(p: any, store?: any, categorySlug?: string) {
  const slug = categorySlug || p.categorySlug || "";
  const images = Array.isArray(p.images)
    ? p.images.filter((url: unknown) => typeof url === "string" && !!url.trim()).slice(0, 5)
    : [];
  return {
    id: p.id,
    title: p.nameAr,
    description: p.descriptionAr || "",
    nameEn: p.nameEn || "",
    descriptionEn: p.descriptionEn || "",
    price: Number(p.priceYer),
    oldPrice: p.compareAtPriceYer ? Number(p.compareAtPriceYer) : null,
    images,
    imageUrl: images[0] || FALLBACK_IMG,
    stock: p.stockQuantity,
    rating: Number(p.averageRating || 0),
    reviewCount: p.reviewCount || 0,
    sales: p.salesCount || 0,
    colors: p.colors || "",
    sizes: p.sizes || "",
    brand: p.brand || "",
    productType: p.productType || null,
    isFeatured: !!p.isFeatured,
    isPublished: p.isPublished !== false,
    category: mainCategoryOfSlug(slug),
    categorySlug: slug,
    categoryName: p.categoryNameAr || "",
    storeId: p.storeId,
    storeName: store?.name || p.storeName || "أناقة",
    storeSlug: store?.slug || p.storeSlug || "",
    storeCity: store?.city || "",
    slug: p.slug,
    createdAt: p.createdAt,
  };
}

export async function enrichProducts(rows: any[]) {
  if (!rows.length) return [];
  const storeIds = [...new Set(rows.map((r) => r.storeId).filter(Boolean))] as string[];
  const catIds = [...new Set(rows.map((r) => r.categoryId).filter(Boolean))] as string[];
  const productIds = [...new Set(rows.map((r) => r.id).filter(Boolean))] as string[];
  const stores = storeIds.length ? await db.select().from(s.workspaces).where(inArray(s.workspaces.id, storeIds)) : [];
  const cats = catIds.length ? await db.select().from(s.categories).where(inArray(s.categories.id, catIds)) : [];
  const variants = productIds.length
    ? await db.select().from(s.productVariants)
        .where(and(inArray(s.productVariants.productId, productIds), eq(s.productVariants.isActive, true)))
    : [];
  const sMap = new Map(stores.map((x) => [x.id, x]));
  const cMap = new Map(cats.map((x) => [x.id, x]));
  const vMap = new Map<string, any[]>();
  for (const variant of variants) {
    const list = vMap.get(variant.productId) || [];
    list.push({
      id: variant.id,
      sizeLabel: variant.sizeLabel || "",
      colorLabel: variant.colorLabel || "",
      colorHex: variant.colorHex || "",
      imageUrl: variant.imageUrl || "",
      stockQuantity: Number(variant.stockQuantity || 0),
    });
    vMap.set(variant.productId, list);
  }
  return rows.map((r) => {
    const cat = cMap.get(r.categoryId);
    const p: any = mapProduct(r, sMap.get(r.storeId), cat?.slug);
    p.categoryName = cat?.nameAr || "";
    p.variants = vMap.get(r.id) || [];
    if (p.variants.length) {
      p.stock = p.variants.reduce((total: number, variant: any) => total + Number(variant.stockQuantity || 0), 0);
    }
    return p;
  });
}

export function mapOrder(o: any, items: any[]) {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    total: Number(o.totalYer || 0),
    subtotal: Number(o.subtotalYer || 0),
    shipping: Number(o.shippingYer || 0),
    discount: Number(o.discountYer || 0),
    status: o.status,
    paymentMethod: o.paymentMethod,
    currency: o.currency || "YER",
    storeId: o.storeId,
    customerName: o.shippingAddress?.name || "",
    phone: o.shippingAddress?.phone || "",
    city: o.shippingAddress?.city || "",
    address: o.shippingAddress?.address || "",
    createdAt: o.createdAt,
    items: items.map((it: any) => ({
      id: it.id,
      productId: it.productId,
      title: it.productNameAr,
      imageUrl: it.imageUrl || FALLBACK_IMG,
      price: Number(it.unitPriceYer),
      quantity: it.quantity,
      size: it.variantLabel || "",
      storeId: it.storeId,
    })),
  };
}

// KMSVN-native API adapter for Souq Style.
// This deliberately targets KMSVN's real Auth + profiles schema.
// It does not reuse the older anqah-api Drizzle schema, which belongs to ccesz...

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info, x-anqah-token",
  "Access-Control-Max-Age": "86400",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const fail = (message: string, status = 400) => json({ error: message }, status);

function config(req: Request) {
  const base = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  const apiKey = req.headers.get("apikey") || "";
  if (!base || !apiKey) throw new Error("تعذر تهيئة الاتصال الآمن بالخادم.");
  return { base, apiKey };
}

function tokenOf(req: Request): string {
  const custom = req.headers.get("x-anqah-token") || "";
  if (custom) return custom;
  const auth = req.headers.get("authorization") || "";
  return auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
}

async function authFetch(req: Request, path: string, method = "GET", body?: unknown, token = "") {
  const { base, apiKey } = config(req);
  const headers: Record<string, string> = { apikey: apiKey };
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

type AuthUser = { id: string; email?: string; user_metadata?: Record<string, unknown> };

async function verifiedUser(req: Request): Promise<{ user: AuthUser; token: string } | null> {
  const token = tokenOf(req);
  if (!token) return null;
  const { response, payload } = await authFetch(req, "/auth/v1/user", "GET", undefined, token);
  if (!response.ok || !payload?.id) return null;
  return { user: payload as AuthUser, token };
}

async function profileFor(req: Request, userId: string, token: string) {
  const { base, apiKey } = config(req);
  const url = new URL(base + "/rest/v1/profiles");
  url.searchParams.set("id", "eq." + userId);
  url.searchParams.set("select", "id,full_name,email,phone,avatar_url,role,status,is_developer,is_verified,preferred_lang,governorate_code,preferred_theme");
  const response = await fetch(url, {
    headers: { apikey: apiKey, Authorization: "Bearer " + token, Accept: "application/json" },
  });
  if (!response.ok) throw new Error("تعذر تحميل بيانات الحساب.");
  const rows = await response.json();
  return Array.isArray(rows) ? rows[0] ?? null : null;
}

function publicUser(profile: any) {
  if (!profile) return null;
  return {
    id: profile.id,
    name: profile.full_name || "",
    email: profile.email || "",
    phone: profile.phone || "",
    avatarUrl: profile.avatar_url || "",
    role: profile.role,
    status: profile.status,
    isDeveloper: profile.is_developer === true,
    isVerified: profile.is_verified === true,
    accessRole: profile.is_developer ? "system_developer" : profile.role === "admin" ? "system_admin" : profile.role === "merchant" ? "seller" : "customer",
    preferredLanguage: profile.preferred_lang || "ar",
    governorate: profile.governorate_code || "",
    preferredTheme: profile.preferred_theme || "teal",
  };
}

async function handleAuth(req: Request): Promise<Response> {
  if (req.method === "GET") {
    const session = await verifiedUser(req);
    if (!session) return json({ user: null });
    const profile = await profileFor(req, session.user.id, session.token);
    if (!profile || profile.is_deleted) return json({ user: null });
    return json({ user: publicUser(profile), token: session.token });
  }

  if (req.method !== "POST") return fail("الطريقة غير مدعومة", 405);
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "login") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 1 || password.length > 200) {
      return fail("أدخل البريد الإلكتروني وكلمة المرور بصورة صحيحة.");
    }
    const { response, payload } = await authFetch(
      req,
      "/auth/v1/token?grant_type=password",
      "POST",
      { email, password },
    );
    if (!response.ok || !payload?.access_token || !payload?.user?.id) {
      return fail(payload?.msg || payload?.message || payload?.error_description || "البريد أو كلمة المرور غير صحيحة.", response.status === 429 ? 429 : 401);
    }
    const profile = await profileFor(req, payload.user.id, payload.access_token);
    if (!profile || profile.is_deleted) return fail("ملف الحساب غير موجود أو غير متاح.", 403);
    if (profile.status === "suspended" || profile.status === "disabled") return fail("الحساب موقوف. يرجى التواصل مع إدارة سوق ستايل.", 403);
    return json({ user: publicUser(profile), token: payload.access_token });
  }

  if (action === "signup") {
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const phone = String(body.phone || "").trim();
    const digits = phone.replace(/\D/g, "");
    if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < 12 || password.length > 128 || digits.length < 8 || digits.length > 15) {
      return fail("أدخل الاسم والبريد والهاتف الصحيح، واستخدم كلمة مرور لا تقل عن 12 حرفاً.");
    }
    const { response, payload } = await authFetch(req, "/auth/v1/signup", "POST", {
      email,
      password,
      data: { full_name: name, phone },
    });
    if (!response.ok) return fail(payload?.msg || payload?.message || payload?.error_description || "تعذر إنشاء الحساب.", response.status);
    if (!payload?.access_token || !payload?.user?.id) {
      return json({ requiresEmailConfirmation: true, message: "تم إنشاء طلب الحساب. تحقق من بريدك الإلكتروني لإكمال التسجيل." }, 202);
    }
    const profile = await profileFor(req, payload.user.id, payload.access_token);
    if (!profile) return fail("تم إنشاء هوية الدخول لكن تعذر إنشاء ملف الحساب. تواصل مع الإدارة.", 500);
    return json({ user: publicUser(profile), token: payload.access_token }, 201);
  }

  if (action === "logout") {
    const token = tokenOf(req);
    if (token) await authFetch(req, "/auth/v1/logout", "POST", undefined, token);
    return json({ ok: true });
  }

  if (action === "update-password") {
    const session = await verifiedUser(req);
    if (!session) return fail("انتهت جلسة الدخول. سجّل الدخول مجدداً.", 401);
    const password = String(body.password || "");
    if (password.length < 12 || password.length > 128) return fail("يجب أن تتكون كلمة المرور من 12 حرفاً على الأقل.");
    const { response, payload } = await authFetch(req, "/auth/v1/user", "PUT", { password }, session.token);
    if (!response.ok) return fail(payload?.msg || payload?.message || "تعذر تغيير كلمة المرور.", response.status);
    return json({ ok: true });
  }

  if (action === "recover") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("أدخل بريداً إلكترونياً صحيحاً.");
    const { response, payload } = await authFetch(req, "/auth/v1/recover", "POST", { email });
    if (!response.ok) return fail(payload?.msg || payload?.message || "تعذر إرسال رابط الاستعادة.", response.status);
    return json({ ok: true, message: "إن كان البريد مسجلاً، فستصلك تعليمات الاستعادة." });
  }

  return fail("إجراء غير معروف.", 400);
}

async function handleProfile(req: Request): Promise<Response> {
  const session = await verifiedUser(req);
  if (!session) return fail("سجّل الدخول أولاً.", 401);
  const profile = await profileFor(req, session.user.id, session.token);
  if (!profile || profile.is_deleted) return fail("ملف الحساب غير موجود.", 404);
  if (req.method === "GET") return json({ profile: publicUser(profile) });
  if (req.method !== "PATCH") return fail("الطريقة غير مدعومة.", 405);

  const body = await req.json().catch(() => ({}));
  const patch: Record<string, string> = {};
  if (body.fullName !== undefined) {
    const value = String(body.fullName || "").trim();
    if (value.length < 2 || value.length > 120) return fail("الاسم يجب أن يكون بين حرفين و120 حرفاً.");
    patch.full_name = value;
  }
  if (body.phone !== undefined) {
    const value = String(body.phone || "").trim();
    const digits = value.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) return fail("رقم الهاتف غير صحيح.");
    patch.phone = value;
  }
  if (body.avatarPath !== undefined) {
    const value = String(body.avatarPath || "");
    if (value && (!value.startsWith(session.user.id + "/") || value.includes("..") || value.includes("\\"))) {
      return fail("مسار الصورة غير صالح.");
    }
    patch.avatar_url = value;
  }
  if (body.preferredLanguage !== undefined) {
    const value = String(body.preferredLanguage);
    if (value !== "ar" && value !== "en") return fail("لغة الحساب غير مدعومة.");
    patch.preferred_lang = value;
  }
  if (Object.keys(patch).length === 0) return fail("لا توجد بيانات صالحة للتحديث.");
  const { base, apiKey } = config(req);
  const url = new URL(base + "/rest/v1/profiles");
  url.searchParams.set("id", "eq." + session.user.id);
  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      apikey: apiKey,
      Authorization: "Bearer " + session.token,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(patch),
  });
  const result = await response.json().catch(() => []);
  if (!response.ok) {
    console.error("KMSVN profile update failed", response.status, result);
    return fail("تعذر تحديث الملف الشخصي. تحقق من البيانات والصلاحيات.", response.status);
  }
  const fresh = Array.isArray(result) ? result[0] : null;
  return json({ profile: publicUser(fresh || await profileFor(req, session.user.id, session.token)) });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  try {
    if (url.pathname.endsWith("/health")) return json({ ok: true, service: "kmsvn-api", database: "kmsvnkjethemjvwtafgp" });
    if (url.pathname.endsWith("/api/auth")) return await handleAuth(req);
    if (url.pathname.endsWith("/api/profile")) return await handleProfile(req);
    return fail("المسار غير موجود.", 404);
  } catch (error) {
    console.error("KMSVN API error", error);
    return fail(error instanceof Error ? error.message : "حدث خطأ غير متوقع.", 500);
  }
});

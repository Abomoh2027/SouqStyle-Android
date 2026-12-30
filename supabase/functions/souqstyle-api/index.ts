// Souq Style API for the KMSVN production schema.
// This function validates user JWTs with Supabase Auth and uses the caller's
// JWT for PostgREST/Storage operations so database RLS remains authoritative.

const BASE = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const API_KEY = Deno.env.get("SUPABASE_ANON_KEY")
  || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
  || "";
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Access-Control-Max-Age": "86400",
};

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function fail(message: string, status = 400): Response {
  return response({ error: message }, status);
}

function tokenOf(req: Request): string {
  const value = req.headers.get("authorization") || "";
  const match = value.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

async function bodyOf(req: Request): Promise<any> {
  try { return await req.json(); } catch { return {}; }
}

async function authFetch(path: string, method = "GET", body?: unknown, token = ""): Promise<any> {
  const headers: Record<string, string> = { apikey: API_KEY };
  if (token) headers.Authorization = "Bearer " + token;
  else if (API_KEY) headers.Authorization = "Bearer " + API_KEY;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + "/auth/v1" + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = result.msg || result.message || result.error_description || result.error || "Authentication request failed";
    const err = new Error(String(message));
    (err as any).status = res.status;
    throw err;
  }
  return result;
}

async function rest(path: string, token = "", method = "GET", body?: unknown, prefer = ""): Promise<any> {
  const headers: Record<string, string> = {
    apikey: API_KEY,
    Authorization: "Bearer " + (token || API_KEY),
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(BASE + "/rest/v1/" + path.replace(/^\/+/, ""), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await res.json().catch(() => null);
  if (!res.ok) {
    const message = result?.message || result?.hint || result?.details || "Database request failed";
    const err = new Error(String(message));
    (err as any).status = res.status;
    throw err;
  }
  return result;
}

async function storageFetch(path: string, token: string, method: string, body?: BodyInit, contentType = ""): Promise<any> {
  const headers: Record<string, string> = { apikey: API_KEY, Authorization: "Bearer " + token };
  if (contentType) headers["Content-Type"] = contentType;
  const res = await fetch(BASE + "/storage/v1" + path, { method, headers, body });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(result.message || "Storage request failed");
    (err as any).status = res.status;
    throw err;
  }
  return result;
}

function safeJsonString(value: unknown): string {
  return String(value || "").replace(/[,\(\)"\\]/g, "");
}

async function signedAvatar(path: unknown, token: string): Promise<string> {
  if (typeof path !== "string" || !path || path.startsWith("http")) return typeof path === "string" ? path : "";
  try {
    const signed = await storageFetch(
      "/object/sign/avatars/" + path.split("/").map(encodeURIComponent).join("/"),
      token,
      "POST",
      JSON.stringify({ expiresIn: 3600 }),
      "application/json",
    );
    const value = signed.signedURL || signed.signedUrl || "";
    if (!value) return "";
    return value.startsWith("http") ? value : BASE + "/storage/v1" + (value.startsWith("/") ? value : "/" + value);
  } catch {
    return "";
  }
}

async function currentUser(req: Request): Promise<{ auth: any; profile: any; token: string } | null> {
  const token = tokenOf(req);
  if (!token || !API_KEY || !BASE) return null;
  let authUser: any;
  try { authUser = await authFetch("/user", "GET", undefined, token); }
  catch { return null; }
  if (!authUser?.id) return null;
  const rows = await rest(
    "profiles?id=eq." + encodeURIComponent(authUser.id)
      + "&select=id,full_name,phone,avatar_url,role,is_verified,is_developer,status,is_deleted,email,email_verified,preferred_lang,preferred_theme,gender_code,governorate_code,created_at",
    token,
  );
  const profile = Array.isArray(rows) ? rows[0] : null;
  if (!profile || profile.is_deleted) return null;
  return { auth: authUser, profile, token };
}

async function userPayload(ctx: { auth: any; profile: any; token: string }): Promise<any> {
  const memberships = await rest("rpc/list_my_store_workspaces", ctx.token, "POST", {});
  const teams = Array.isArray(memberships) ? memberships : [];
  const first = teams[0] || null;
  const permissionSet = new Set<string>();
  for (const team of teams) {
    for (const permission of (Array.isArray(team.permissions) ? team.permissions : [])) permissionSet.add(String(permission));
  }
  let role = String(ctx.profile.role || "customer");
  if (ctx.profile.is_developer) role = "developer";
  else if (role === "admin") role = "system_admin";
  else if (role === "merchant") role = "merchant";
  else if (first?.member_role) {
    const map: Record<string, string> = {
      sales_manager: "sales_manager",
      sales_staff: "sales_employee",
      marketing_manager: "marketing_manager",
      marketing_staff: "marketing_employee",
      delivery_manager: "delivery_manager",
      delivery_staff: "delivery_employee",
      delivery: "delivery_employee",
      customer_service_manager: "customer_service_manager",
      customer_service_staff: "customer_service_employee",
      support: "customer_service_employee",
    };
    role = map[String(first.member_role)] || role;
  }
  const access = teams.map((team: any) => ({
    storeId: team.store_id,
    storeName: team.store_name,
    isOwner: !!team.is_owner,
    memberRole: team.member_role,
    permissions: Array.isArray(team.permissions) ? team.permissions : [],
  }));
  return {
    id: ctx.profile.id,
    name: ctx.profile.full_name || ctx.auth.user_metadata?.full_name || "",
    email: ctx.auth.email || ctx.profile.email || "",
    phone: ctx.profile.phone || "",
    avatarUrl: await signedAvatar(ctx.profile.avatar_url, ctx.token),
    role,
    rawRole: ctx.profile.role,
    isDeveloper: !!ctx.profile.is_developer,
    isVerified: !!ctx.profile.is_verified,
    accountStatus: ctx.profile.status || "pending",
    emailVerified: !!ctx.profile.email_verified,
    preferredLanguage: ctx.profile.preferred_lang || "ar",
    preferredTheme: ctx.profile.preferred_theme || "teal",
    genderCode: ctx.profile.gender_code || "",
    governorateCode: ctx.profile.governorate_code || "",
    primaryWorkspaceId: first?.store_id || "",
    storeName: first?.store_name || "",
    permissions: [...permissionSet],
    storeAccess: access,
  };
}

function sessionPayload(session: any, user: any) {
  return {
    user,
    token: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at || Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600),
  };
}

async function authRoute(req: Request): Promise<Response> {
  if (req.method === "GET") {
    const ctx = await currentUser(req);
    if (!ctx) return fail("انتهت الجلسة أو يلزم تسجيل الدخول مجدداً.", 401);
    return response({ user: await userPayload(ctx) });
  }
  if (req.method !== "POST") return fail("الطريقة غير مدعومة", 405);
  const body = await bodyOf(req);
  const action = String(body.action || "");
  if (action === "login") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!email || !password) return fail("أدخل البريد الإلكتروني وكلمة المرور.", 400);
    try {
      const session = await authFetch("/token?grant_type=password", "POST", { email, password });
      const ctx = await currentUser(new Request(req.url, { headers: { Authorization: "Bearer " + session.access_token } }));
      if (!ctx) return fail("تعذر قراءة ملف الحساب بعد تسجيل الدخول.", 403);
      return response(sessionPayload(session, await userPayload(ctx)));
    } catch (error) {
      return fail(error instanceof Error ? error.message : "بيانات الدخول غير صحيحة.", (error as any).status || 401);
    }
  }
  if (action === "signup") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || "").trim();
    const phone = String(body.phone || "").trim();
    if (!email || !name || !password) return fail("أكمل الاسم والبريد وكلمة المرور.", 400);
    if (password.length < 10) return fail("استخدم كلمة مرور لا تقل عن 10 أحرف.", 400);
    try {
      const result = await authFetch("/signup", "POST", {
        email,
        password,
        data: { full_name: name, phone },
      });
      if (!result.session?.access_token) {
        return response({
          requiresEmailVerification: true,
          email,
          message: "تم إنشاء طلب الحساب. افتح رسالة التحقق المرسلة إلى بريدك لإكمال التسجيل.",
        }, 202);
      }
      const ctx = await currentUser(new Request(req.url, { headers: { Authorization: "Bearer " + result.session.access_token } }));
      if (!ctx) return fail("تم إنشاء الهوية، لكن ملف الحساب لم يجهز بعد.", 202);
      return response(sessionPayload(result.session, await userPayload(ctx)), 201);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "تعذر إنشاء الحساب.", (error as any).status || 400);
    }
  }
  if (action === "refresh") {
    const refreshToken = String(body.refreshToken || "");
    if (!refreshToken) return fail("رمز تحديث الجلسة غير موجود.", 400);
    try {
      const session = await authFetch("/token?grant_type=refresh_token", "POST", { refresh_token: refreshToken });
      const ctx = await currentUser(new Request(req.url, { headers: { Authorization: "Bearer " + session.access_token } }));
      if (!ctx) return fail("تعذر استعادة ملف الحساب.", 401);
      return response(sessionPayload(session, await userPayload(ctx)));
    } catch (error) {
      return fail(error instanceof Error ? error.message : "انتهت الجلسة.", (error as any).status || 401);
    }
  }
  if (action === "logout") {
    const token = tokenOf(req);
    if (token) {
      try { await authFetch("/logout", "POST", undefined, token); } catch { /* local sign-out still proceeds */ }
    }
    return response({ ok: true });
  }
  return fail("عملية مصادقة غير معروفة.", 400);
}

async function profileRoute(req: Request): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.", 401);
  if (req.method === "GET") return response({ profile: await userPayload(ctx) });
  if (req.method === "PATCH") {
    const body = await bodyOf(req);
    const patch: Record<string, unknown> = {};
    if (body.fullName !== undefined || body.name !== undefined) {
      const name = String(body.fullName ?? body.name ?? "").trim();
      if (name.length < 2 || name.length > 120) return fail("الاسم يجب أن يكون بين حرفين و120 حرفاً.", 400);
      patch.full_name = name;
    }
    if (body.phone !== undefined) {
      const phone = String(body.phone || "").trim();
      if (phone.length < 8 || phone.length > 24) return fail("رقم الهاتف غير صحيح.", 400);
      patch.phone = phone;
    }
    if (body.preferredLanguage !== undefined) {
      const lang = String(body.preferredLanguage);
      if (!["ar","en"].includes(lang)) return fail("لغة الحساب غير مدعومة.", 400);
      patch.preferred_lang = lang;
    }
    if (body.preferredTheme !== undefined) {
      const theme = String(body.preferredTheme);
      if (!["teal","rose","blue","gold","dark"].includes(theme)) return fail("نسق العرض غير مدعوم.", 400);
      patch.preferred_theme = theme;
    }
    if (body.genderCode !== undefined) patch.gender_code = String(body.genderCode || "") || null;
    if (body.governorateCode !== undefined) patch.governorate_code = String(body.governorateCode || "") || null;
    if (!Object.keys(patch).length) return fail("لا توجد بيانات قابلة للتحديث.", 400);
    patch.updated_at = new Date().toISOString();
    await rest("profiles?id=eq." + encodeURIComponent(ctx.auth.id), ctx.token, "PATCH", patch, "return=minimal");
    const fresh = await currentUser(new Request(req.url, { headers: { Authorization: "Bearer " + ctx.token } }));
    return response({ profile: fresh ? await userPayload(fresh) : null, updated: true });
  }
  return fail("الطريقة غير مدعومة", 405);
}

async function passwordRoute(req: Request): Promise<Response> {
  if (req.method !== "POST") return fail("الطريقة غير مدعومة", 405);
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.", 401);
  const body = await bodyOf(req);
  const password = String(body.password || "");
  if (password.length < 10 || password.length > 128) return fail("استخدم كلمة مرور من 10 إلى 128 حرفاً.", 400);
  try {
    await authFetch("/user", "PUT", { password }, ctx.token);
    return response({ ok: true, message: "تم تحديث كلمة المرور. استخدمها في تسجيل الدخول القادم." });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "تعذر تحديث كلمة المرور.", (error as any).status || 400);
  }
}

function validImageBytes(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (mime === "image/webp") return bytes.length > 12
    && String.fromCharCode(...bytes.slice(0,4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  return false;
}

async function avatarRoute(req: Request): Promise<Response> {
  if (req.method !== "POST") return fail("الطريقة غير مدعومة", 405);
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.", 401);
  const form = await req.formData();
  const file = form.get("avatar");
  if (!(file instanceof File)) return fail("اختر صورة شخصية أولاً.", 400);
  if (file.size < 1 || file.size > 3 * 1024 * 1024) return fail("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.", 400);
  const mime = file.type.toLowerCase();
  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "";
  if (!ext) return fail("الصيغ المدعومة: JPG وPNG وWebP.", 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validImageBytes(bytes, mime)) return fail("محتوى الصورة لا يطابق نوع الملف.", 400);
  const path = ctx.auth.id + "/" + crypto.randomUUID() + "." + ext;
  try {
    await storageFetch(
      "/object/avatars/" + path.split("/").map(encodeURIComponent).join("/"),
      ctx.token,
      "POST",
      bytes,
      mime,
    );
    await rest("profiles?id=eq." + encodeURIComponent(ctx.auth.id), ctx.token, "PATCH", { avatar_url: path, updated_at: new Date().toISOString() }, "return=minimal");
    const url = await signedAvatar(path, ctx.token);
    return response({ ok: true, avatarUrl: url });
  } catch (error) {
    try { await storageFetch("/object/avatars/" + path.split("/").map(encodeURIComponent).join("/"), ctx.token, "DELETE"); } catch { /* best effort cleanup */ }
    return fail(error instanceof Error ? error.message : "تعذر رفع الصورة.", (error as any).status || 400);
  }
}

async function productCatalog(req: Request, url: URL): Promise<Response> {
  const id = url.searchParams.get("id") || "";
  const productsQuery = "products?select=id,store_id,merchant_id,category_id,name,name_en,description,description_en,brand,price,compare_at_price,stock,image_url,is_active,is_deleted,created_at,sku,barcode&is_active=eq.true&is_deleted=eq.false&order=created_at.desc&limit=120"
    + (id ? "&id=eq." + encodeURIComponent(id) : "");
  const products = await rest(productsQuery);
  if (!Array.isArray(products) || !products.length) return id ? fail("المنتج غير موجود أو غير منشور.",404) : response({ products: [], stores: [], categories: [] });
  const storeIds = [...new Set(products.map((p: any) => p.store_id).filter(Boolean))];
  const categoryIds = [...new Set(products.map((p: any) => p.category_id).filter(Boolean))];
  const productIds = products.map((p: any) => p.id);
  const [stores, categories, variants] = await Promise.all([
    storeIds.length ? rest("stores?select=id,name,name_en,slug,city,is_active,is_deleted,owner_id&id=in.(" + storeIds.join(",") + ")&is_active=eq.true&is_deleted=eq.false") : Promise.resolve([]),
    rest("categories?select=id,parent_id,name,slug,sort_order,is_active,is_deleted&is_active=eq.true&is_deleted=eq.false&order=sort_order.asc"),
    productIds.length ? rest("product_variants?select=id,product_id,size_code,color_code,stock,price_override,sku,is_active,is_deleted&product_id=in.(" + productIds.join(",") + ")&is_active=eq.true&is_deleted=eq.false") : Promise.resolve([]),
  ]);
  const storeMap = new Map((stores || []).map((s: any) => [s.id,s]));
  const categoryMap = new Map((categories || []).map((c: any) => [c.id,c]));
  const variantsByProduct = new Map<string, any[]>();
  for (const variant of (variants || [])) {
    const list = variantsByProduct.get(variant.product_id) || [];
    list.push(variant);
    variantsByProduct.set(variant.product_id,list);
  }
  const normalized = products
    .filter((p: any) => storeMap.has(p.store_id))
    .map((p: any) => {
      const store: any = storeMap.get(p.store_id);
      const category: any = categoryMap.get(p.category_id);
      const mainCategory: any = category?.parent_id ? categoryMap.get(category.parent_id) : category;
      const pv = variantsByProduct.get(p.id) || [];
      return {
        id:p.id,
        storeId:p.store_id,
        title:p.name,
        nameEn:p.name_en || "",
        description:p.description || "",
        descriptionEn:p.description_en || "",
        brand:p.brand || "",
        category:mainCategory?.slug || category?.slug || "all",
        categorySlug:category?.slug || "",
        categoryName:category?.name || "منتجات متنوعة",
        price:Number(p.price || 0),
        oldPrice:p.compare_at_price === null ? null : Number(p.compare_at_price),
        imageUrl:p.image_url || "",
        stock:Number(p.stock || 0),
        createdAt:p.created_at,
        sku:p.sku || "",
        barcode:p.barcode || "",
        storeName:store.name || "",
        storeNameEn:store.name_en || "",
        variants:pv.map((v: any) => ({
          id:v.id,
          sizeLabel:v.size_code || "",
          colorLabel:v.color_code || "",
          stockQuantity:Number(v.stock || 0),
          priceOverride:v.price_override === null ? null : Number(v.price_override),
          sku:v.sku || "",
        })),
      };
    });
  const q = String(url.searchParams.get("q") || "").trim().toLowerCase();
  const sub = String(url.searchParams.get("subcategory") || "");
  const main = String(url.searchParams.get("main") || "");
  const storeSlug = String(url.searchParams.get("store") || "");
  let result = normalized;
  if (q) result = result.filter((p: any) => [p.title,p.nameEn,p.description,p.descriptionEn,p.brand,p.storeName,p.categoryName].join(" ").toLowerCase().includes(q));
  if (sub) result = result.filter((p: any) => p.categorySlug === sub);
  if (main && main !== "all") result = result.filter((p: any) => {
    const category = String(p.category || "");
    const value = category.toLowerCase();
    const map: Record<string,string[]> = {
      clothes:["clothes","clothing","fashion"], shoes:["shoes","footwear"], bags:["bags","handbags"],
      furnishings:["furnishings","furniture","home_furnishings"], home:["home","home_essentials","household"],
      cosmetics:["cosmetics","beauty","perfumes"], accessories:["accessories","jewelry"],
    };
    return (map[main] || [main]).includes(value);
  });
  if (storeSlug) {
    const store = (stores || []).find((s: any) => s.slug === storeSlug);
    result = store ? result.filter((p: any) => p.storeId === store.id) : [];
  }
  if (id) return response({ product: result[0] || null, reviews: [] });
  const storeCards = (stores || []).map((s: any) => ({
    id:s.id,name:s.name,nameEn:s.name_en || "",slug:s.slug || "",city:s.city || "",
    productCount:normalized.filter((p: any) => p.storeId===s.id).length,
  }));
  return response({ products: result, stores: storeCards, categories });
}

async function route(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers:CORS});
  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const index = parts.indexOf("souqstyle-api");
  const path = "/" + (index >= 0 ? parts.slice(index + 1) : parts).join("/");
  if (!BASE || !API_KEY) return fail("تهيئة خدمة قاعدة البيانات غير مكتملة.",500);
  if (path === "/health" || path === "/api/health") {
    return response({ok:true,app:"souq-style",backend:"kmsvn-supabase-edge",time:new Date().toISOString()});
  }
  try {
    if (path === "/api/auth") return await authRoute(req);
    if (path === "/api/profile") return await profileRoute(req);
    if (path === "/api/profile/password") return await passwordRoute(req);
    if (path === "/api/profile/avatar") return await avatarRoute(req);
    if (path === "/api/products" && req.method === "GET") return await productCatalog(req,url);
    return fail("هذه الخدمة لم تجهز بعد في واجهة KMSVN API.",501);
  } catch (error) {
    const status = (error as any)?.status || 500;
    console.error("souqstyle-api",path,error);
    return fail(status === 401 ? "سجّل الدخول مجدداً." : "تعذر إكمال العملية حالياً.",status);
  }
}

Deno.serve(route);

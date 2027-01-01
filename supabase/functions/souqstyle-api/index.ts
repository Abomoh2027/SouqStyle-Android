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

async function signedStorage(bucket: string, path: string, token: string, expiresIn = 3600): Promise<string> {
  const signed = await storageFetch(
    "/object/sign/" + encodeURIComponent(bucket) + "/" + path.split("/").map(encodeURIComponent).join("/"),
    token,
    "POST",
    JSON.stringify({expiresIn}),
    "application/json",
  );
  const value = signed.signedURL || signed.signedUrl || "";
  return value ? (value.startsWith("http") ? value : BASE + "/storage/v1" + (value.startsWith("/") ? value : "/" + value)) : "";
}

async function currentUser(req: Request): Promise<{ auth: any; profile: any; token: string } | null> {
  const token = tokenOf(req);
  if (!token || !API_KEY || !BASE) return null;
  let authUser: any;
  try { authUser = await authFetch("/user", "GET", undefined, token); }
  catch { return null; }
  // Supabase Anonymous Auth users also receive the authenticated Postgres role.
  // Reject them before any application API route performs profile or RPC work.
  if (!authUser?.id || authUser.is_anonymous === true) return null;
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
  const systemRows = (ctx.profile.role === "admin" || ctx.profile.is_developer)
    ? await rest("rpc/my_system_permissions", ctx.token, "POST", {})
    : [];
  const systemPermissions = Array.isArray(systemRows)
    ? systemRows.map((x: any) => String(x.permission_code || "")).filter(Boolean)
    : [];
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
    permissions: [...new Set([...permissionSet,...systemPermissions])],
    systemPermissions,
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
  if (action === "resend") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("أدخل بريداً إلكترونياً صحيحاً لإعادة إرسال رسالة التأكيد.",400);
    try {
      await authFetch("/resend","POST",{type:"signup",email});
    } catch (error) {
      // Keep the response generic to avoid revealing whether an email is registered.
      console.warn("signup confirmation resend unavailable",(error as any)?.status || "unknown");
    }
    return response({ok:true,message:"إذا كان البريد صالحاً ولم يتم تأكيده، فستصلك رسالة تأكيد جديدة."});
  }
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
      const requestedRole = ["customer","merchant","marketer"].includes(String(body.role || "customer"))
        ? String(body.role || "customer")
        : "customer";
      const result = await authFetch("/signup", "POST", {
        email,
        password,
        data: { full_name: name, phone },
      });
      const allowlistedDeveloper = email === "eng.allessani2027@gmail.com";
      if (!allowlistedDeveloper && result.user?.id) {
        try {
          await rest("account_requests", "", "POST", {
            full_name: name,
            email,
            phone: phone || null,
            role: requestedRole,
            status: "pending",
          }, "return=minimal");
        } catch (requestError) {
          console.error("account request insert failed", requestError);
        }
      }
      if (!result.session?.access_token) {
        return response({
          requiresEmailVerification: true,
          email,
          message: allowlistedDeveloper
            ? "تم إنشاء طلب حساب المطوّر. افتح رسالة التحقق المرسلة إلى هذا البريد؛ بعد تأكيده ستُفعّل صلاحيات المطوّر تلقائياً من قاعدة البيانات."
            : "تم إنشاء الحساب. افتح رسالة التحقق المرسلة إلى بريدك، ثم انتظر اعتماد الإدارة إذا كان نوع الحساب يتطلب ذلك.",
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
  const previousPath = String(ctx.profile.avatar_url || "");
  try {
    await storageFetch(
      "/object/avatars/" + path.split("/").map(encodeURIComponent).join("/"),
      ctx.token,
      "POST",
      new Blob([bytes], { type: mime }),
      mime,
    );
    await rest("profiles?id=eq." + encodeURIComponent(ctx.auth.id), ctx.token, "PATCH", { avatar_url: path }, "return=minimal");
    const url = await signedAvatar(path, ctx.token);
    if (
      previousPath !== path
      && previousPath.startsWith(ctx.auth.id + "/")
      && previousPath.split("/").length === 2
    ) {
      try {
        await storageFetch(
          "/object/avatars/" + previousPath.split("/").map(encodeURIComponent).join("/"),
          ctx.token,
          "DELETE",
        );
      } catch (cleanupError) {
        console.warn("Could not remove the previous profile avatar", cleanupError);
      }
    }
    return response({ ok: true, avatarUrl: url });
  } catch (error) {
    try { await storageFetch("/object/avatars/" + path.split("/").map(encodeURIComponent).join("/"), ctx.token, "DELETE"); } catch { /* best effort cleanup */ }
    return fail(error instanceof Error ? error.message : "تعذر رفع الصورة.", (error as any).status || 400);
  }
}


async function inventoryReportRoute(req: Request,url: URL): Promise<Response> {
  const ctx=await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  const teams=await rest("rpc/list_my_store_workspaces",ctx.token,"POST",{});
  const memberships=Array.isArray(teams)?teams:[];
  const storeId=String(url.searchParams.get("workspaceId") || url.searchParams.get("storeId") || memberships[0]?.store_id || "");
  const member=memberships.find((x: any)=>x.store_id===storeId);
  const systemRows=await rest("rpc/my_system_permissions",ctx.token,"POST",{});
  const systemCodes=new Set((Array.isArray(systemRows)?systemRows:[]).map((x: any)=>String(x.permission_code)));
  const hasPermission=!!member && (
    member.is_owner
    || (Array.isArray(member.permissions) && member.permissions.includes("inventory.manage"))
    || ctx.profile.is_developer
    || systemCodes.has("system.admin.full")
  );
  if (!hasPermission) return fail("لا تملك صلاحية عرض تقرير مخزون هذا المتجر.",403);
  const [inventory,lowStock]=await Promise.all([
    rest("rpc/get_store_inventory",ctx.token,"POST",{p_store:storeId}),
    rest("rpc/get_store_low_stock",ctx.token,"POST",{p_store:storeId,p_limit:50}),
  ]);
  const rows=Array.isArray(inventory)?inventory:[];
  const discrepancies=rows.map((product: any)=>{
    const variants=Array.isArray(product.variants)?product.variants:[];
    const activeVariants=variants.filter((v: any)=>v.is_active!==false);
    if (!activeVariants.length) return null;
    const variantStock=activeVariants.reduce((sum: number,v: any)=>sum+Number(v.stock||0),0);
    const catalogStock=Number(product.stock||0);
    if (variantStock===catalogStock) return null;
    return {
      product_id:product.product_id,
      product_name:product.name,
      variant_label:activeVariants.map((v: any)=>[v.size_code,v.color_code].filter(Boolean).join(" / ")).filter(Boolean).join("، "),
      catalog_stock:catalogStock,
      branch_stock:variantStock,
    };
  }).filter(Boolean);
  return response({
    discrepancies,
    lowStock:(Array.isArray(lowStock)?lowStock:[]).map((x: any)=>({
      productId:x.product_id,name:x.product_name,stock:Number(x.stock||0),threshold:Number(x.low_stock_threshold||0),
    })),
    productCount:rows.length,
    variantProducts:rows.filter((x: any)=>Array.isArray(x.variants)&&x.variants.some((v: any)=>v.is_active!==false)).length,
  });
}


async function checkoutOptionsRoute(req: Request): Promise<Response> {
  if (req.method !== "GET") return fail("الطريقة غير مدعومة",405);
  const [payments,shipping] = await Promise.all([
    rest("ref_payment_methods?select=code,name_ar,name_en,description_ar,requires_proof&is_active=eq.true&is_deleted=eq.false&order=sort_order.asc"),
    rest("ref_shipping_methods?select=code,name_ar,name_en,description_ar,base_fee,eta_days&is_active=eq.true&is_deleted=eq.false&order=sort_order.asc"),
  ]);
  return response({
    paymentMethods:(payments || []).map((p: any)=>({
      code:p.code,nameAr:p.name_ar,nameEn:p.name_en || "",
      description:p.description_ar || "",requiresProof:!!p.requires_proof,
    })),
    shippingMethods:(shipping || []).map((s: any)=>({
      code:s.code,nameAr:s.name_ar,nameEn:s.name_en || "",
      description:s.description_ar || "",baseFee:Number(s.base_fee || 0),etaDays:Number(s.eta_days || 0),
    })),
  });
}

async function storesRoute(req: Request): Promise<Response> {
  if (req.method === "GET") {
    const ctx = await currentUser(req);
    if (!ctx) return fail("سجّل الدخول أولاً.",401);
    const memberships = await rest("rpc/list_my_store_workspaces",ctx.token,"POST",{});
    return response({stores:Array.isArray(memberships)?memberships:[]});
  }
  if (req.method !== "POST") return fail("الطريقة غير مدعومة",405);
  const ctx=await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  const body=await bodyOf(req);
  const name=String(body.name || body.storeName || "").trim();
  const description=String(body.description || "").trim();
  const phone=String(body.phone || ctx.profile.phone || "").trim();
  const city=String(body.city || "").trim();
  const address=String(body.address || "").trim();
  const governorateCode=String(body.governorateCode || "").trim();
  if (name.length<2 || name.length>120) return fail("اسم المتجر يجب أن يكون بين حرفين و120 حرفاً.",400);
  if (phone.length && phone.length<8) return fail("رقم هاتف المتجر غير صحيح.",400);
  if (governorateCode) {
    const governorates=await rest("ref_governorates?select=code&code=eq."+encodeURIComponent(governorateCode)+"&is_active=eq.true");
    if (!Array.isArray(governorates) || !governorates.length) return fail("المحافظة المختارة غير معتمدة.",400);
  }
  const sellerTypes=await rest("ref_seller_types?select=code&is_active=eq.true&order=code.asc",ctx.token);
  const sellerTypeCodes=Array.isArray(sellerTypes)?sellerTypes.map((x: any)=>String(x.code)):[];
  if (!sellerTypeCodes.length) return fail("لا توجد أنواع متاجر مفعّلة حالياً. تواصل مع الإدارة.",409);
  const requestedSellerType=String(body.sellerTypeCode || "");
  const sellerTypeCode=sellerTypeCodes.includes(requestedSellerType)
    ? requestedSellerType
    : sellerTypeCodes[0];
  const created=await rest("stores",ctx.token,"POST",{
    owner_id:ctx.auth.id,
    name,
    description:description || null,
    phone:phone || null,
    seller_type_code:sellerTypeCode,
    governorate_code:governorateCode || null,
    address:address || city || null,
    currency_code:["YER","SAR","AED"].includes(String(body.currencyCode)) ? String(body.currencyCode) : "YER",
    delivery_fee:Number.isFinite(Number(body.deliveryFee)) && Number(body.deliveryFee)>=0 ? Number(body.deliveryFee) : 0,
    offers_delivery:body.offersDelivery !== false,
  },"return=representation");
  const store=Array.isArray(created)?created[0]:created;
  const refreshed=await currentUser(new Request(req.url,{headers:{Authorization:"Bearer "+ctx.token}}));
  return response({
    ok:true,
    store:store ? {id:store.id,name:store.name,isActive:store.is_active} : null,
    user:refreshed ? await userPayload(refreshed) : null,
  },201);
}


async function shipmentsRoute(req: Request): Promise<Response> {
  const ctx=await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);

  if (req.method==="GET") {
    const rows=await rest(
      "shipments?select=id,order_id,method_code,carrier,tracking_no,status,fee,estimated_delivery,shipped_at,delivered_at,assigned_to,assigned_by,assigned_at,created_at&is_deleted=eq.false&order=created_at.desc&limit=100",
      ctx.token,
    );
    const shipmentRows=Array.isArray(rows)?rows:[];
    const orderIds=[...new Set(shipmentRows.map((x: any)=>x.order_id).filter(Boolean))];
    const orders=orderIds.length
      ? await rest("orders?select=id,ref_code,store_id,customer_id,shipping_address,phone,total,currency_code,created_at&is_deleted=eq.false&id=in.("+orderIds.join(",")+")",ctx.token)
      : [];
    const items=orderIds.length
      ? await rest("order_items?select=id,order_id,product_name,qty,unit_price&order_id=in.("+orderIds.join(",")+")",ctx.token)
      : [];
    const orderMap=new Map((orders||[]).map((o: any)=>[o.id,o]));
    return response({
      shipments:shipmentRows.map((s: any)=>{
        const order: any=orderMap.get(s.order_id);
        return {
          id:s.id,orderId:s.order_id,orderNumber:order?.ref_code || String(s.order_id).slice(0,8),
          storeId:order?.store_id || "",customerId:order?.customer_id || "",
          address:order?.shipping_address || "",phone:order?.phone || "",
          total:Number(order?.total || 0),currency:order?.currency_code || "YER",
          methodCode:s.method_code,carrier:s.carrier || "",trackingNo:s.tracking_no || "",
          status:s.status,fee:Number(s.fee || 0),estimatedDelivery:s.estimated_delivery || "",
          shippedAt:s.shipped_at,deliveredAt:s.delivered_at,
          assignedTo:s.assigned_to || "",assignedBy:s.assigned_by || "",assignedAt:s.assigned_at,
          createdAt:s.created_at,
          items:(items||[]).filter((it: any)=>it.order_id===s.order_id).map((it: any)=>({
            id:it.id,title:it.product_name,quantity:Number(it.qty || 1),unitPrice:Number(it.unit_price || 0),
          })),
        };
      }),
    });
  }

  if (req.method==="POST") {
    const body=await bodyOf(req);
    if (body.action!=="assign") return fail("نوع العملية غير معروف.",400);
    const shipmentId=String(body.shipmentId || "");
    const userId=String(body.userId || "");
    if (!isValidUuid(shipmentId) || !isValidUuid(userId)) return fail("معرّف الشحنة أو الموظف غير صحيح.",400);
    const shipmentRows=await rest("shipments?select=id,order_id&is_deleted=eq.false&id=eq."+encodeURIComponent(shipmentId),ctx.token);
    const shipment=Array.isArray(shipmentRows)?shipmentRows[0]:null;
    if (!shipment) return fail("الشحنة غير موجودة أو غير متاحة.",404);
    const orderRows=await rest("orders?select=id,store_id&is_deleted=eq.false&id=eq."+encodeURIComponent(shipment.order_id),ctx.token);
    const order=Array.isArray(orderRows)?orderRows[0]:null;
    if (!order) return fail("الطلب المرتبط بالشحنة غير متاح.",404);
    const [teams,systemRows]=await Promise.all([
      rest("rpc/list_my_store_workspaces",ctx.token,"POST",{}),
      rest("rpc/my_system_permissions",ctx.token,"POST",{}),
    ]);
    const member=(Array.isArray(teams)?teams:[]).find((x: any)=>x.store_id===order.store_id);
    const systemCodes=new Set((Array.isArray(systemRows)?systemRows:[]).map((x: any)=>String(x.permission_code)));
    const platformAdmin=!!ctx.profile.is_developer || systemCodes.has("system.admin.full");
    const canManage=!!member && (member.is_owner || (member.permissions||[]).includes("shipments.manage"));
    if (!canManage && !platformAdmin) return fail("لا تملك صلاحية إسناد الشحنات في هذا المتجر.",403);
    await rest("shipments?id=eq."+encodeURIComponent(shipmentId),ctx.token,"PATCH",{assigned_to:userId},"return=minimal");
    return response({ok:true,assignedTo:userId});
  }

  if (req.method==="PATCH") {
    const body=await bodyOf(req);
    const shipmentId=String(body.id || body.shipmentId || "");
    const status=String(body.status || "");
    if (!isValidUuid(shipmentId)) return fail("معرّف الشحنة غير صحيح.",400);
    if (!["packed","shipped","delivered","returned"].includes(status)) return fail("حالة الشحنة غير مسموحة.",400);
    const rows=await rest("shipments?select=id,order_id&is_deleted=eq.false&id=eq."+encodeURIComponent(shipmentId),ctx.token);
    const shipment=Array.isArray(rows)?rows[0]:null;
    if (!shipment) return fail("الشحنة غير موجودة أو غير متاحة.",404);
    const orderRows=await rest("orders?select=id,store_id&is_deleted=eq.false&id=eq."+encodeURIComponent(shipment.order_id),ctx.token);
    const order=Array.isArray(orderRows)?orderRows[0]:null;
    if (!order) return fail("الطلب المرتبط بالشحنة غير متاح.",404);
    const [teams,systemRows]=await Promise.all([
      rest("rpc/list_my_store_workspaces",ctx.token,"POST",{}),
      rest("rpc/my_system_permissions",ctx.token,"POST",{}),
    ]);
    const member=(Array.isArray(teams)?teams:[]).find((x: any)=>x.store_id===order.store_id);
    const permissions=new Set(Array.isArray(member?.permissions)?member.permissions:[]);
    const systemCodes=new Set((Array.isArray(systemRows)?systemRows:[]).map((x: any)=>String(x.permission_code)));
    const manager=!!member && (member.is_owner || permissions.has("shipments.manage"))
      || !!ctx.profile.is_developer || systemCodes.has("system.admin.full");
    const patch: Record<string,unknown>={status};
    if (manager) {
      if (body.carrier!==undefined) patch.carrier=String(body.carrier||"").slice(0,120) || null;
      if (body.trackingNo!==undefined) patch.tracking_no=String(body.trackingNo||"").slice(0,120) || null;
      if (body.estimatedDelivery!==undefined) {
        const date=String(body.estimatedDelivery||"");
        if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("تاريخ التسليم المتوقع غير صحيح.",400);
        patch.estimated_delivery=date || null;
      }
    } else if (body.carrier!==undefined || body.trackingNo!==undefined || body.estimatedDelivery!==undefined) {
      return fail("موظف التوصيل يستطيع تحديث الحالة فقط. تغيير بيانات الإسناد أو الناقل متاح للمدير.",403);
    }
    await rest("shipments?id=eq."+encodeURIComponent(shipmentId),ctx.token,"PATCH",patch,"return=minimal");
    return response({ok:true,status});
  }

  return fail("الطريقة غير مدعومة",405);
}

async function reviewsRoute(req: Request): Promise<Response> {
  if (req.method === "GET") {
    const url=new URL(req.url);
    const productId=String(url.searchParams.get("productId") || "");
    if (!isValidUuid(productId)) return fail("معرّف المنتج غير صحيح.",400);
    const rows=await rest("reviews?select=id,product_id,customer_id,rating,comment,created_at&product_id=eq."+encodeURIComponent(productId)+"&is_deleted=eq.false&order=created_at.desc&limit=100");
    return response({reviews:(rows||[]).map((r: any)=>({
      id:r.id,productId:r.product_id,userId:r.customer_id,userName:"عميل",
      rating:Number(r.rating||0),comment:r.comment || "",createdAt:r.created_at,
      images:[],canReport:false,
    }))});
  }
  if (req.method === "POST") {
    const ctx=await currentUser(req);
    if (!ctx) return fail("سجّل الدخول أولاً.",401);
    const body=await bodyOf(req);
    const productId=String(body.productId || "");
    const orderId=String(body.orderId || "");
    const rating=Number(body.rating);
    const comment=String(body.comment || "").trim().slice(0,2000);
    if (!isValidUuid(productId) || !isValidUuid(orderId) || !Number.isInteger(rating) || rating<1 || rating>5 || comment.length<3) {
      return fail("أكمل المنتج والطلب وتقييم النجوم والتعليق.",400);
    }
    const orders=await rest("orders?select=id,store_id,status&id=eq."+encodeURIComponent(orderId)+"&customer_id=eq."+encodeURIComponent(ctx.auth.id)+"&is_deleted=eq.false&limit=1",ctx.token);
    const order=Array.isArray(orders)?orders[0]:null;
    if (!order || order.status!=="delivered") return fail("يمكنك تقييم المنتج بعد استلام الطلب فقط.",403);
    const lines=await rest("order_items?select=id,product_id,store_id&order_id=eq."+encodeURIComponent(orderId)+"&product_id=eq."+encodeURIComponent(productId),ctx.token);
    const item=Array.isArray(lines)?lines[0]:null;
    if (!item) return fail("المنتج ليس ضمن الطلب المحدد.",403);
    const duplicate=await rest("reviews?select=id&product_id=eq."+encodeURIComponent(productId)+"&order_id=eq."+encodeURIComponent(orderId)+"&customer_id=eq."+encodeURIComponent(ctx.auth.id)+"&is_deleted=eq.false",ctx.token);
    if (Array.isArray(duplicate) && duplicate.length) return fail("سبق أن أرسلت تقييماً لهذا المنتج ضمن الطلب.",409);
    const inserted=await rest("reviews",ctx.token,"POST",{
      store_id:item.store_id,product_id:productId,order_id:orderId,
      customer_id:ctx.auth.id,rating,comment,is_deleted:false,
    },"return=representation");
    return response({ok:true,review:Array.isArray(inserted)?inserted[0]:inserted},201);
  }
  return fail("الطريقة غير مدعومة",405);
}

async function productCatalog(req: Request, url: URL): Promise<Response> {
  if (url.searchParams.get("inventoryReport")==="1") return await inventoryReportRoute(req,url);
  const id = url.searchParams.get("id") || "";
  const scope = url.searchParams.get("scope") || "public";
  let token = "";
  let storeScope = "";
  if (scope === "store") {
    const ctx = await currentUser(req);
    if (!ctx) return fail("سجّل الدخول أولاً.",401);
    token = ctx.token;
    const [teams,systemRows] = await Promise.all([
      rest("rpc/list_my_store_workspaces",token,"POST",{}),
      rest("rpc/my_system_permissions",token,"POST",{}),
    ]);
    const systemCodes=new Set((Array.isArray(systemRows)?systemRows:[]).map((x: any)=>String(x.permission_code)));
    const platformAdmin=!!ctx.profile.is_developer || systemCodes.has("system.admin.full");
    const selected = String(url.searchParams.get("storeId") || (Array.isArray(teams) ? teams[0]?.store_id : "") || "");
    const team = (Array.isArray(teams) ? teams : []).find((x: any)=>x.store_id===selected);
    const permitted = !!team && (
      team.is_owner
      || (Array.isArray(team.permissions) && (team.permissions.includes("products.manage") || team.permissions.includes("inventory.manage")))
      || platformAdmin
    );
    if (!permitted) return fail("لا تملك صلاحية عرض منتجات هذا المتجر.",403);
    storeScope = selected;
  }
  const filters = scope === "store"
    ? "&store_id=eq." + encodeURIComponent(storeScope) + "&is_deleted=eq.false"
    : "&is_active=eq.true&is_deleted=eq.false";
  const productsQuery = "products?select=id,store_id,merchant_id,category_id,name,name_en,description,description_en,brand,price,compare_at_price,stock,image_url,is_active,is_deleted,created_at,sku,barcode,gender_code,age_group_code,material,tags,low_stock_threshold&order=created_at.desc&limit=200"
    + filters
    + (id ? "&id=eq." + encodeURIComponent(id) : "");
  const products = await rest(productsQuery,token);
  if (!Array.isArray(products) || !products.length) return id ? fail("المنتج غير موجود أو غير متاح.",404) : response({ products: [], stores: [], categories: [] });
  const storeIds = [...new Set(products.map((p: any) => p.store_id).filter(Boolean))];
  const productIds = products.map((p: any) => p.id);
  const [stores,categories,variants,images] = await Promise.all([
    storeIds.length
      ? rest("stores?select=id,name,name_en,slug,governorate_code,is_active,is_deleted&id=in.(" + storeIds.join(",") + ")" + (scope==="store" ? "" : "&is_active=eq.true&is_deleted=eq.false"),token)
      : Promise.resolve([]),
    rest("categories?select=id,parent_id,name,slug,sort_order,is_active,is_deleted&is_active=eq.true&is_deleted=eq.false&order=sort_order.asc",token),
    productIds.length
      ? rest("product_variants?select=id,product_id,size_code,color_code,color_hex,stock,price_override,sku,barcode,is_active,is_deleted&product_id=in.(" + productIds.join(",") + ")&is_active=eq.true&is_deleted=eq.false",token)
      : Promise.resolve([]),
    productIds.length
      ? rest("product_images?select=product_id,url,alt,sort_order,is_primary&product_id=in.(" + productIds.join(",") + ")&order=sort_order.asc",token)
      : Promise.resolve([]),
  ]);
  const storeMap = new Map<string, any>((stores || []).map((s: any) => [String(s.id),s]));
  const categoryMap = new Map((categories || []).map((cat: any) => [cat.id,cat]));
  const variantsByProduct = new Map<string,any[]>();
  for (const variant of (variants || [])) {
    const list = variantsByProduct.get(variant.product_id) || [];
    list.push(variant);
    variantsByProduct.set(variant.product_id,list);
  }
  const imagesByProduct = new Map<string,any[]>();
  for (const image of (images || [])) {
    const list = imagesByProduct.get(image.product_id) || [];
    list.push(image);
    imagesByProduct.set(image.product_id,list);
  }
  const normalized: any[] = products
    .filter((p: any)=>storeMap.has(p.store_id))
    .map((p: any)=>{
      const store: any = storeMap.get(p.store_id);
      const category: any = categoryMap.get(p.category_id);
      const mainCategory: any = category?.parent_id ? categoryMap.get(category.parent_id) : category;
      const pv = variantsByProduct.get(p.id) || [];
      const pi = imagesByProduct.get(p.id) || [];
      const allImages = [...new Set([p.image_url,...pi.map((x: any)=>x.url)].filter(Boolean))];
      return {
        id:p.id,storeId:p.store_id,title:p.name,nameEn:p.name_en || "",
        description:p.description || "",descriptionEn:p.description_en || "",brand:p.brand || "",
        category:mainCategory?.slug || category?.slug || "all",
        categorySlug:category?.slug || "",categoryName:category?.name || "منتجات متنوعة",
        price:Number(p.price || 0),oldPrice:p.compare_at_price === null ? null : Number(p.compare_at_price),
        imageUrl:p.image_url || allImages[0] || "",images:allImages,
        stock:Number(p.stock || 0),lowStockThreshold:Number(p.low_stock_threshold ?? 3),
        createdAt:p.created_at,isPublished:!!p.is_active,
        sku:p.sku || "",barcode:p.barcode || "",
        genderCode:p.gender_code || "unisex",ageGroupCode:p.age_group_code || "",
        material:p.material || "",tags:Array.isArray(p.tags)?p.tags:[],
        storeName:store.name || "",storeNameEn:store.name_en || "",
        variants:pv.map((v: any)=>({
          id:v.id,sizeLabel:v.size_code || "",colorLabel:v.color_code || "",colorHex:v.color_hex || "",
          stockQuantity:Number(v.stock || 0),
          priceOverride:v.price_override === null ? null : Number(v.price_override),
          sku:v.sku || "",barcode:v.barcode || "",
        })),
      };
    });
  const q = String(url.searchParams.get("q") || "").trim().toLowerCase();
  const sub = String(url.searchParams.get("subcategory") || "");
  const main = String(url.searchParams.get("main") || "");
  const storeSlug = String(url.searchParams.get("store") || "");
  let result = normalized;
  if (q) result = result.filter((p: any)=>[p.title,p.nameEn,p.description,p.descriptionEn,p.brand,p.storeName,p.categoryName].join(" ").toLowerCase().includes(q));
  if (sub) result = result.filter((p: any)=>p.categorySlug===sub);
  if (main && main!=="all") result = result.filter((p: any)=>{
    const value = String(p.category || "").toLowerCase();
    const map: Record<string,string[]> = {
      clothes:["clothes","clothing","fashion","men","women","kids","abayas","sport"],
      shoes:["shoes","footwear"],
      bags:["bags","handbags"],
      furnishings:["furnishings","furniture","home_furnishing","home_furnishings"],
      home:["home","home_tools","home_essentials","household"],
      cosmetics:["cosmetics","beauty","perfumes"],
      accessories:["accessories","jewelry","watches"],
    };
    return (map[main] || [main]).includes(value);
  });
  if (storeSlug) result = result.filter((p: any)=>storeMap.get(p.storeId)?.slug===storeSlug);
  if (id) {
    const reviewRows = await rest("reviews?select=id,product_id,customer_id,rating,comment,created_at&product_id=eq." + encodeURIComponent(id) + "&is_deleted=eq.false&order=created_at.desc&limit=100");
    const reviews = (reviewRows || []).map((r: any)=>({
      id:r.id,productId:r.product_id,userId:r.customer_id,userName:"عميل",
      rating:Number(r.rating || 0),comment:r.comment || "",createdAt:r.created_at,
      images:[],canReport:false,
    }));
    const ratings=reviews.map((x: any)=>x.rating).filter((x: number)=>x>0);
    if (result[0]) {
      result[0].reviewCount=reviews.length;
      result[0].rating=ratings.length ? Number((ratings.reduce((sum: number,x: number)=>sum+x,0)/ratings.length).toFixed(1)) : 0;
    }
    return response({product:result[0] || null,reviews});
  }
  const storeCards = (stores || []).map((s: any)=>({
    id:s.id,name:s.name,nameEn:s.name_en || "",slug:s.slug || "",city:s.governorate_code || "",
    productCount:normalized.filter((p: any)=>p.storeId===s.id).length,
  }));
  return response({products:result,stores:storeCards,categories});
}


async function uploadProductImage(dataUrl: string, storeId: string, token: string): Promise<string> {
  const match = String(dataUrl || "").match(/^data:(image\/(?:jpeg|png|webp|avif));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) throw new Error("إحدى صور المنتج ليست بصيغة صورة مدعومة.");
  const mime = match[1].toLowerCase();
  const raw = atob(match[2]);
  if (raw.length < 16 || raw.length > 5 * 1024 * 1024) throw new Error("حجم صورة المنتج يجب ألا يتجاوز 5 ميجابايت.");
  const bytes = Uint8Array.from(raw, ch => ch.charCodeAt(0));
  if (mime !== "image/avif" && !validImageBytes(bytes,mime)) throw new Error("محتوى الصورة لا يطابق نوع الملف.");
  if (mime === "image/avif" && String.fromCharCode(...bytes.slice(4,12)).indexOf("ftyp")<0) throw new Error("ملف AVIF غير صالح.");
  const ext = mime==="image/jpeg" ? "jpg" : mime==="image/png" ? "png" : mime==="image/webp" ? "webp" : "avif";
  const path = storeId + "/" + crypto.randomUUID() + "." + ext;
  await storageFetch(
    "/object/product-images/" + path.split("/").map(encodeURIComponent).join("/"),
    token,
    "POST",
    new Blob([bytes.slice().buffer as ArrayBuffer],{type:mime}),
    mime,
  );
  return BASE + "/storage/v1/object/public/product-images/" + path.split("/").map(encodeURIComponent).join("/");
}

async function productManagementRoute(req: Request, url: URL): Promise<Response> {
  if (req.method === "GET") return await productCatalog(req,url);
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method === "POST") {
    const body = await bodyOf(req);
    const [memberships,systemRows] = await Promise.all([
      rest("rpc/list_my_store_workspaces",ctx.token,"POST",{}),
      rest("rpc/my_system_permissions",ctx.token,"POST",{}),
    ]);
    const teams = Array.isArray(memberships) ? memberships : [];
    const systemCodes=new Set((Array.isArray(systemRows)?systemRows:[]).map((x: any)=>String(x.permission_code)));
    const platformAdmin=!!ctx.profile.is_developer || systemCodes.has("system.admin.full");
    const storeId = String(body.storeId || teams[0]?.store_id || "");
    const team = teams.find((x: any)=>x.store_id===storeId);
    if (!/^[0-9a-f-]{36}$/i.test(storeId) || !team || !(
      team.is_owner
      || (Array.isArray(team.permissions) && team.permissions.includes("products.manage"))
      || platformAdmin
    )) return fail("لا تملك صلاحية إدارة منتجات هذا المتجر.",403);

    const dataUrls = Array.isArray(body.imageDataUrls) ? body.imageDataUrls.slice(0,3) : [];
    let imageUrls: string[] = [];
    if (dataUrls.length) {
      for (const dataUrl of dataUrls) imageUrls.push(await uploadProductImage(String(dataUrl),storeId,ctx.token));
    } else {
      const external = String(body.imageUrl || "").trim();
      if (!/^https:\/\//i.test(external)) return fail("اختر صورة للمنتج من الهاتف أو أضف رابط صورة آمن يبدأ بـ HTTPS.",400);
      imageUrls = [external];
    }

    const variants = (Array.isArray(body.variants) ? body.variants : []).slice(0,100).map((v: any)=>({
      id:v.id || undefined,
      size_code:String(v.sizeLabel || "").trim() || null,
      color_code:String(v.colorLabel || "").trim() || null,
      color_hex:String(v.colorHex || "").trim() || null,
      stock:Number(v.stockQuantity ?? v.stock ?? 0),
      sku:String(v.sku || "").trim() || null,
      barcode:String(v.barcode || "").trim() || null,
      price_override:v.priceOverride === undefined || v.priceOverride === null || v.priceOverride === "" ? null : Number(v.priceOverride),
    }));
    if (variants.some((v: any)=>!Number.isInteger(v.stock) || v.stock<0 || v.stock>100000)) {
      return fail("توجد كمية غير صحيحة في تركيبات المقاس واللون.",400);
    }
    const preferredCategory = String(body.categorySlug || "").trim();
    const categoryMap: Record<string,string> = {
      clothes: "clothes",
      shoes: "shoes",
      bags: "bags",
      cosmetics: "cosmetics",
      accessories: "accessories",
      furnishings: "furnishings",
      home: "home",
    };
    const fallbackCategory = categoryMap[String(body.category || "")] || "";
    const categoryLookup = preferredCategory
      ? await rest("categories?select=id,slug&slug=eq."+encodeURIComponent(preferredCategory)+"&is_active=eq.true&is_deleted=eq.false",ctx.token)
      : [];
    const fallbackLookup = (!Array.isArray(categoryLookup) || !categoryLookup.length) && fallbackCategory
      ? await rest("categories?select=id,slug&slug=eq."+encodeURIComponent(fallbackCategory)+"&is_active=eq.true&is_deleted=eq.false",ctx.token)
      : [];
    const categoryId = (Array.isArray(categoryLookup) && categoryLookup[0]?.id)
      || (Array.isArray(fallbackLookup) && fallbackLookup[0]?.id)
      || null;
    const product = {
      id:body.id || undefined,
      store_id:storeId,
      name:String(body.title || body.name || "").trim(),
      name_en:String(body.nameEn || "").trim() || null,
      description:String(body.description || "").trim(),
      description_en:String(body.descriptionEn || "").trim() || null,
      brand:String(body.brand || "").trim() || null,
      price:Number(body.price),
      compare_at_price:body.oldPrice === undefined || body.oldPrice === "" ? null : Number(body.oldPrice),
      stock:variants.length ? variants.reduce((sum: number,v: any)=>sum+v.stock,0) : Number(body.stock || 0),
      image_url:imageUrls[0],
      category_id:categoryId,
      sku:String(body.sku || "").trim() || null,
      barcode:String(body.barcode || "").trim() || null,
      gender_code:["male","female","unisex"].includes(String(body.genderCode)) ? String(body.genderCode) : "unisex",
      age_group_code:String(body.ageGroupCode || "").trim() || null,
      material:String(body.material || "").trim() || null,
      tags:Array.isArray(body.tags) ? body.tags.map(String).map((s: string)=>s.trim()).filter(Boolean).slice(0,30) : [],
      low_stock_threshold:Number.isInteger(Number(body.lowStockThreshold)) && Number(body.lowStockThreshold)>=0 ? Number(body.lowStockThreshold) : 3,
      is_active:body.isActive !== false,
    };
    if (!product.name || !Number.isFinite(product.price) || product.price<=0) return fail("اسم المنتج والسعر الصحيح مطلوبان.",400);
    if (!Number.isInteger(product.stock) || product.stock<0) return fail("كمية المخزون غير صحيحة.",400);

    const saved = await rest("rpc/save_store_product_v2",ctx.token,"POST",{
      p_product:product,
      p_variants:variants,
    });
    const savedProduct = saved?.product || null;
    const productId = savedProduct?.id;
    let imagesSaved = false;
    if (productId && (!body.id || dataUrls.length>0)) {
      if (body.id) {
        await rest("product_images?product_id=eq."+encodeURIComponent(productId),ctx.token,"DELETE",undefined,"return=minimal");
      }
      try {
        await rest("product_images",ctx.token,"POST",imageUrls.map((image,index)=>({
          product_id:productId,url:image,alt:String(body.title || body.name || "Product"),
          sort_order:index,is_primary:index===0,
        })),"return=minimal");
        imagesSaved = true;
      } catch (error) {
        console.error("product image metadata insert failed",error);
      }
    }
    return response({
      ok:true,
      product:savedProduct,
      variants:saved?.variants || [],
      uploadedImageCount:dataUrls.length,
      imagesSaved,
    },201);
  }
  if (req.method === "PATCH") {
    const body = await bodyOf(req);
    if (body.action !== "adjustVariantStock") return fail("عملية تعديل المنتج غير مدعومة بعد.",501);
    const productId = String(body.id || "");
    const variantId = String(body.variantId || "") || null;
    const delta = Number(body.delta);
    const note = String(body.note || "").slice(0,500);
    if (!/^[0-9a-f-]{36}$/i.test(productId) || !Number.isInteger(delta) || delta===0 || Math.abs(delta)>10000) {
      return fail("بيانات تسوية المخزون غير صحيحة.",400);
    }
    const stockQuantity = await rest("rpc/adjust_stock",ctx.token,"POST",{
      p_product:productId,p_variant:variantId,p_delta:delta,
      p_type:"adjustment",p_note:note,
    });
    return response({ok:true,stockQuantity:Number(stockQuantity)});
  }
  return fail("الطريقة غير مدعومة",405);
}

async function teamRoute(req: Request,url: URL): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  const teams = await rest("rpc/list_my_store_workspaces",ctx.token,"POST",{});
  const memberships = Array.isArray(teams) ? teams : [];
  const systemRows = await rest("rpc/my_system_permissions",ctx.token,"POST",{});
  const systemCodes = new Set((Array.isArray(systemRows)?systemRows:[]).map((x: any)=>String(x.permission_code)));
  const platformAdmin = !!ctx.profile.is_developer || systemCodes.has("system.admin.full");
  if (req.method==="GET" && url.searchParams.get("permissions")==="1") {
    const rows=await rest("ref_permissions?select=code,name_ar,name_en,is_delegable&is_active=eq.true&is_delegable=eq.true&order=code",ctx.token);
    return response({permissions:(rows||[]).map((p: any)=>({code:p.code,nameAr:p.name_ar,nameEn:p.name_en||""}))});
  }
  if (req.method==="GET") {
    const storeId = String(url.searchParams.get("storeId") || memberships[0]?.store_id || "");
    if (!isValidUuid(storeId)) return fail("معرّف المتجر غير صحيح.",400);
    const team = memberships.find((x: any)=>x.store_id===storeId);
    if (!(team?.is_owner || platformAdmin)) {
      return fail("إدارة واعتماد فريق المتجر متاحة لمالك المتجر أو الإدارة العليا المخولة.",403);
    }
    const [result,storeRows] = await Promise.all([
      rest("rpc/list_store_team",ctx.token,"POST",{p_store:storeId}),
      rest("stores?select=id,delegation_enabled&id=eq."+encodeURIComponent(storeId)+"&is_deleted=eq.false",ctx.token),
    ]);
    const store = Array.isArray(storeRows)?storeRows[0]:null;
    return response({
      team:Array.isArray(result)?result:[],
      delegationEnabled:!!store?.delegation_enabled,
      storeId,
    });
  }
  if (req.method==="POST") {
    const body = await bodyOf(req);
    const storeId = String(body.storeId || memberships[0]?.store_id || "");
    const team = memberships.find((x: any)=>x.store_id===storeId);
    if (!isValidUuid(storeId) || !(team?.is_owner || platformAdmin)) {
      return fail("إضافة أعضاء الفريق متاحة لمالك المتجر أو مدير المنصة الكامل.",403);
    }
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.memberRole || body.role || "");
    const permissions = Array.isArray(body.permissions) ? body.permissions.map(String) : null;
    if (!email || !role) return fail("البريد ونوع عضوية الفريق مطلوبان.",400);
    const memberId = await rest("rpc/add_store_member",ctx.token,"POST",{
      p_store:storeId,p_email:email,p_member_role:role,p_permissions:permissions,
    });
    return response({ok:true,memberId},201);
  }
  if (req.method==="PATCH") {
    const body = await bodyOf(req);
    const memberId = String(body.memberId || body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(memberId)) return fail("معرّف عضو الفريق غير صحيح.",400);
    if (body.action==="permissions") {
      const permissions = Array.isArray(body.permissions) ? body.permissions.map(String) : [];
      await rest("rpc/set_member_permissions",ctx.token,"POST",{p_member:memberId,p_permissions:permissions});
      return response({ok:true});
    }
    if (body.action==="active") {
      await rest("store_members?id=eq."+encodeURIComponent(memberId),ctx.token,"PATCH",{is_active:!!body.isActive},"return=minimal");
      return response({ok:true});
    }
    if (body.action==="delegation") {
      const storeId=String(body.storeId || memberships[0]?.store_id || "");
      const team=memberships.find((x: any)=>x.store_id===storeId);
      if (!team || !(team.is_owner || platformAdmin)) return fail("تغيير إعدادات التفويض متاح لمالك المتجر أو الإدارة العليا.",403);
      await rest("rpc/set_store_delegation",ctx.token,"POST",{p_store:storeId,p_enabled:!!body.enabled});
      return response({ok:true,enabled:!!body.enabled});
    }
    return fail("نوع تحديث الفريق غير معروف.",400);
  }
  return fail("الطريقة غير مدعومة",405);
}

async function adminRoute(req: Request): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  const rows = await rest("rpc/my_system_permissions",ctx.token,"POST",{});
  const permissions = new Set((Array.isArray(rows)?rows:[]).map((x: any)=>String(x.permission_code)));
  const developer = !!ctx.profile.is_developer;
  const isPlatformAdmin = developer || permissions.has("system.admin.full");
  const canReview = developer || isPlatformAdmin || permissions.has("accounts.review");
  const canViewAccounts = developer || isPlatformAdmin || permissions.has("accounts.view");
  const canManageSystemPermissions = developer || permissions.has("system.permissions.manage");

  if (req.method==="GET") {
    if (!canReview && !canViewAccounts) return fail("لا تملك صلاحية الوصول إلى لوحة الإدارة.",403);
    const canReportCommissions = isPlatformAdmin || permissions.has("commissions.report");
    const [requestRows,userRows,permissionRows,grantRows,storeRows,commissionRows,commissionReportRows,reminderRows,collectionRows,allocationRows] = await Promise.all([
      canReview
        ? rest("account_requests?select=id,full_name,email,phone,role,status,note,created_at,reviewed_by,reviewed_at&order=created_at.desc&limit=200",ctx.token)
        : Promise.resolve([]),
      canViewAccounts
        ? rest("profiles?select=id,full_name,email,phone,role,is_developer,is_verified,status,is_deleted,created_at&order=created_at.desc&limit=500",ctx.token)
        : Promise.resolve([]),
      canManageSystemPermissions
        ? rest("system_permissions?select=code,name_ar,name_en,is_active&is_active=eq.true&order=code",ctx.token)
        : Promise.resolve([]),
      canManageSystemPermissions
        ? rest("system_user_permissions?select=user_id,permission_code,granted_by,created_at",ctx.token)
        : Promise.resolve([]),
      isPlatformAdmin
        ? rest("stores?select=id,name,owner_id,is_active,is_deleted,is_verified,delegation_enabled,created_at&is_deleted=eq.false&order=created_at.desc&limit=500",ctx.token)
        : Promise.resolve([]),
      canReportCommissions
        ? rest("commission_ledger?select=*&limit=1000",ctx.token).catch(()=>[])
        : Promise.resolve([]),
      canReportCommissions
        ? rest("rpc/get_commission_collection_report",ctx.token,"POST",{p_store_id:null}).catch(()=>null)
        : Promise.resolve([]),
      canReportCommissions
        ? rest("rpc/get_commission_whatsapp_reminders",ctx.token,"POST",{p_store_id:null}).catch(()=>[])
        : Promise.resolve([]),
      canReportCommissions
        ? rest("commission_collections?select=id,store_id,amount,currency_code,reference_no,notes,received_by,received_at,created_at&order=received_at.desc&limit=200",ctx.token).catch(()=>[])
        : Promise.resolve([]),
      canReportCommissions
        ? rest("commission_collection_allocations?select=id,store_id,collection_id,order_id,amount,created_at&order=created_at.asc&limit=1000",ctx.token).catch(()=>[])
        : Promise.resolve([]),
    ]);
    const users=(userRows||[]).filter((x: any)=>!x.is_deleted).map((u: any)=>({
      id:u.id,name:u.full_name || "",email:u.email || "",phone:u.phone || "",
      role:u.is_developer?"developer":u.role==="admin"?"system_admin":u.role,
      rawRole:u.role,isDeveloper:!!u.is_developer,isVerified:!!u.is_verified,status:u.status,
    }));
    const requests=(requestRows||[]).map((r: any)=>({
      id:r.id,fullName:r.full_name,email:r.email,phone:r.phone,
      requestedRole:r.role,status:r.status,note:r.note,createdAt:r.created_at,
      reviewedAt:r.reviewed_at,
    }));
    const activeUsers=users.filter((u: any)=>u.status==="active").length;
    const merchantCount=users.filter((u: any)=>u.rawRole==="merchant").length;
    const customerCount=users.filter((u: any)=>u.rawRole==="customer").length;
    const pendingMerchantCount=requests.filter((r: any)=>r.status==="pending" && r.requestedRole==="merchant").length;
    const storeList=Array.isArray(storeRows)?storeRows:[];
    const storeIds=storeList.map((s: any)=>s.store_id).filter(Boolean);
    let productCounts: any[]=[];
    let orderCounts: any[]=[];
    if (isPlatformAdmin && storeIds.length) {
      [productCounts,orderCounts]=await Promise.all([
        rest("products?select=store_id,id&is_deleted=eq.false&store_id=in.("+storeIds.join(",")+")",ctx.token),
        rest("orders?select=store_id,id&is_deleted=eq.false&store_id=in.("+storeIds.join(",")+")",ctx.token),
      ]);
    }
    const ownerIds=[...new Set(storeList.map((s: any)=>s.owner_id).filter(Boolean))];
    const ownerRows=ownerIds.length
      ? await rest("profiles?select=id,full_name,email&id=in.("+ownerIds.join(",")+")",ctx.token)
      : [];
    const ownerMap=new Map((ownerRows||[]).map((p: any)=>[p.id,p]));
    const workspaces=storeList.map((s: any)=>({
      id:s.id,name:s.name,ownerName:(ownerMap.get(s.owner_id) as any)?.full_name || "",
      ownerEmail:(ownerMap.get(s.owner_id) as any)?.email || "",
      city:"",status:s.is_active?"active":"inactive",
      productsCount:(productCounts||[]).filter((p: any)=>p.store_id===s.id).length,
      ordersCount:(orderCounts||[]).filter((o: any)=>o.store_id===s.id).length,
      isVerified:!!s.is_verified,delegationEnabled:!!s.delegation_enabled,trialDaysLeft:null,
    }));
    const commissionList=Array.isArray(commissionRows)?commissionRows:[];
    const commissionReports=(Array.isArray(commissionReportRows)?commissionReportRows:[]).map((r: any)=>({
      storeId:r.store_id,storeName:r.store_name || "",ownerName:r.owner_name || "",
      storePhone:r.store_phone || "",whatsappPhone:r.whatsapp_phone || "",
      ordersCount:Number(r.orders_count || 0),grossSales:Number(r.gross_sales || 0),
      commissionTotal:Number(r.commission_total || 0),pendingCommission:Number(r.pending_commission || 0),
      collectedCommission:Number(r.collected_commission || 0),commissionRate:Number(r.commission_rate || 0),
      trialEndsAt:r.trial_ends_at || null,collectionMessage:r.collection_message || "",
    }));
    const commissionHistory=(Array.isArray(collectionRows)?collectionRows:[]).map((c: any)=>({
      id:c.id,storeId:c.store_id,amount:Number(c.amount || 0),currencyCode:c.currency_code || "YER",
      referenceNo:c.reference_no || "",notes:c.notes || "",receivedBy:c.received_by || "",
      receivedAt:c.received_at || c.created_at,
      allocations:(Array.isArray(allocationRows)?allocationRows:[])
        .filter((a: any)=>a.collection_id===c.id)
        .map((a: any)=>({orderId:a.order_id,amount:Number(a.amount || 0)})),
    }));
    const commissionReminders=(Array.isArray(reminderRows)?reminderRows:[]).map((r: any)=>({
      storeId:r.store_id,storeName:r.store_name || "",ownerName:r.owner_name || "",
      whatsappPhone:r.whatsapp_phone || "",pendingCommission:Number(r.pending_commission || 0),
      currencyCode:r.currency_code || "YER",message:r.collection_message || "",whatsappUrl:r.whatsapp_url || "",
    }));
    const commissionTotals={
      available:canReportCommissions && Array.isArray(commissionReportRows),
      gross:commissionReports.reduce((sum: number,r: any)=>sum+r.grossSales,0),
      due:commissionReports.reduce((sum: number,r: any)=>sum+r.pendingCommission,0),
      collected:commissionReports.reduce((sum: number,r: any)=>sum+r.collectedCommission,0),
      commissionTotal:commissionReports.reduce((sum: number,r: any)=>sum+r.commissionTotal,0),
      count:commissionList.length,
      waivedCount:commissionList.filter((r: any)=>r.status==="waived").length,
      note:"الرصيد المستحق محسوب من الطلبات المسلّمة والمدفوعة والمسجلة في دفتر التحصيل، بعد خصم التحصيلات الجزئية والكلية.",
    };
    return response({
      stats:{
        users:users.length,totalUsers:users.length,activeUsers,
        customers:customerCount,merchants:merchantCount,
        pendingMerchants:pendingMerchantCount,pendingUsers:users.filter((u: any)=>u.status==="pending").length,
        pendingRequests:requests.filter((r: any)=>r.status==="pending").length,
      },
      users,requests,workspaces,commissionTotals,
      commissionReports,commissionHistory,commissionReminders,
      catalog:(permissionRows||[]).map((p: any)=>({
        code:p.code,nameAr:p.name_ar,titleAr:p.name_ar,nameEn:p.name_en,
        isActive:p.is_active,
        delegable:!["system.admin.full","system.permissions.manage"].includes(p.code),
        platformGrantable:p.code==="system.admin.full",
      })),
      platformGrants:(grantRows||[]).map((g: any)=>({
        userId:g.user_id,permissionCode:g.permission_code,allowed:true,grantedBy:g.granted_by,createdAt:g.created_at,
      })),
      currentPermissions:[...permissions],
      isDeveloper:developer,
    });
  }
  if (req.method==="POST") {
    const body=await bodyOf(req);
    if (body.action==="recordCommissionCollection") {
      if (!(developer || isPlatformAdmin || permissions.has("commissions.report"))) {
        return fail("تسجيل تحصيل العمولات متاح للمطور أو المدير المفوض بتقرير العمولات فقط.",403);
      }
      const storeId=String(body.storeId || "");
      const amount=Number(body.amount);
      const referenceNo=String(body.referenceNo || "").trim().slice(0,120);
      const notes=String(body.notes || "").trim().slice(0,500);
      if (!isValidUuid(storeId) || !Number.isFinite(amount) || amount<=0 || Math.round(amount*100)!==amount*100) {
        return fail("اختر متجراً وأدخل مبلغاً موجباً بدقتين عشريتين كحد أقصى.",400);
      }
      const result=await rest("rpc/record_commission_collection",ctx.token,"POST",{
        p_store_id:storeId,p_amount:amount,p_reference_no:referenceNo || null,p_notes:notes || null,
      });
      return response({ok:true,collection:result});
    }
    if (body.action==="reviewRequest") {
      if (!canReview) return fail("لا تملك صلاحية مراجعة طلبات الحسابات.",403);
      const requestId=String(body.requestId || "");
      if (!/^[0-9a-f-]{36}$/i.test(requestId)) return fail("معرّف طلب التسجيل غير صحيح.",400);
      const result=await rest("rpc/review_account_request",ctx.token,"POST",{
        p_request:requestId,p_approve:!!body.approve,p_note:String(body.note || "").slice(0,500),
      });
      if (!result?.ok) return fail(String(result?.error || "تعذر مراجعة طلب التسجيل."),403);
      return response({ok:true,result});
    }
    if (body.action==="approveAccount") {
      if (!canReview) return fail("لا تملك صلاحية اعتماد الحسابات.",403);
      const profileId=String(body.userId || "");
      if (!/^[0-9a-f-]{36}$/i.test(profileId)) return fail("معرّف الحساب غير صحيح.",400);
      await rest("rpc/approve_account",ctx.token,"POST",{p_profile:profileId});
      return response({ok:true});
    }
    if (body.action==="setSystemAdmin") {
      if (!developer) return fail("تعيين مدير النظام متاح لمطور النظام فقط.",403);
      const userId=String(body.userId || "");
      if (!isValidUuid(userId)) return fail("معرّف الحساب غير صحيح.",400);
      const result=await rest("rpc/set_system_admin_role",ctx.token,"POST",{
        p_user_id:userId,
        p_enable:body.enabled!==false,
      });
      return response({ok:true,result});
    }
    if (body.action==="grantPlatformPermission") {
      if (!developer) return fail("منح صلاحيات إدارة المنصة متاح لمطور النظام فقط.",403);
      const userId=String(body.userId || "");
      const code=String(body.permissionCode || "");
      if (!/^[0-9a-f-]{36}$/i.test(userId) || !code) return fail("الحساب والصلاحية مطلوبان.",400);
      await rest("rpc/grant_system_permission",ctx.token,"POST",{
        p_user_id:userId,p_permission_code:code,p_grant:body.allowed!==false,
      });
      return response({ok:true});
    }
    if (body.action==="requestMerchant") {
      const name=String(body.fullName || ctx.profile.full_name || "").trim();
      const email=String(ctx.auth.email || ctx.profile.email || "").trim().toLowerCase();
      const phone=String(body.phone || ctx.profile.phone || "").trim();
      if (!email || name.length<2) return fail("بيانات الحساب غير مكتملة.",400);
      const storeName=String(body.storeName || "").trim();
      const city=String(body.city || "").trim();
      await rest("account_requests",ctx.token,"POST",{
        full_name:name,email,phone:phone||null,role:"merchant",status:"pending",
        note:[storeName?("اسم المتجر: "+storeName):"",city?("المدينة: "+city):""].filter(Boolean).join(" · ") || null,
      },"return=minimal");
      return response({ok:true});
    }
  }
  return fail("عملية الإدارة غير مدعومة.",405);
}

async function productsForIds(ids: string[], token: string): Promise<any[]> {
  if (!ids.length) return [];
  const query = "products?select=id,store_id,merchant_id,category_id,name,name_en,description,description_en,brand,price,compare_at_price,stock,image_url,is_active,is_deleted,created_at,sku,barcode,gender_code,age_group_code,material,tags,low_stock_threshold"
    + "&id=in.(" + ids.map(encodeURIComponent).join(",") + ")&is_active=eq.true&is_deleted=eq.false";
  const products = await rest(query, token);
  if (!Array.isArray(products) || !products.length) return [];
  const storeIds = [...new Set(products.map((p: any) => p.store_id).filter(Boolean))];
  const catIds = [...new Set(products.map((p: any) => p.category_id).filter(Boolean))];
  const productIds = products.map((p: any) => p.id);
  const [stores,categories,variants] = await Promise.all([
    storeIds.length ? rest("stores?select=id,name,name_en,slug,city&id=in.(" + storeIds.join(",") + ")&is_active=eq.true&is_deleted=eq.false",token) : Promise.resolve([]),
    catIds.length ? rest("categories?select=id,parent_id,name,slug&id=in.(" + catIds.join(",") + ")&is_active=eq.true&is_deleted=eq.false",token) : Promise.resolve([]),
    rest("product_variants?select=id,product_id,size_code,color_code,color_hex,stock,price_override,sku,barcode&product_id=in.(" + productIds.join(",") + ")&is_active=eq.true&is_deleted=eq.false",token),
  ]);
  const storeMap = new Map((stores || []).map((s: any) => [s.id,s]));
  const categoryMap = new Map((categories || []).map((x: any) => [x.id,x]));
  const vMap = new Map<string,any[]>();
  for (const v of (variants || [])) {
    const list = vMap.get(v.product_id) || [];
    list.push(v);
    vMap.set(v.product_id,list);
  }
  return products.filter((p: any) => storeMap.has(p.store_id)).map((p: any) => {
    const store: any = storeMap.get(p.store_id);
    const cat: any = categoryMap.get(p.category_id);
    const variantsForProduct = vMap.get(p.id) || [];
    return {
      id:p.id,storeId:p.store_id,title:p.name,nameEn:p.name_en || "",
      description:p.description || "",descriptionEn:p.description_en || "",
      price:Number(p.price || 0),oldPrice:p.compare_at_price === null ? null : Number(p.compare_at_price),
      imageUrl:p.image_url || "",stock:Number(p.stock || 0),createdAt:p.created_at,
      category:cat?.slug || "all",categorySlug:cat?.slug || "",categoryName:cat?.name || "منتجات متنوعة",
      storeName:store.name || "",storeNameEn:store.name_en || "",brand:p.brand || "",
      sku:p.sku || "",barcode:p.barcode || "",genderCode:p.gender_code || "unisex",
      ageGroupCode:p.age_group_code || "",material:p.material || "",tags:Array.isArray(p.tags)?p.tags:[],
      lowStockThreshold:Number(p.low_stock_threshold ?? 3),
      variants:variantsForProduct.map((v: any) => ({
        id:v.id,sizeLabel:v.size_code || "",colorLabel:v.color_code || "",colorHex:v.color_hex || "",
        stockQuantity:Number(v.stock || 0),priceOverride:v.price_override === null ? null : Number(v.price_override),
        sku:v.sku || "",barcode:v.barcode || "",
      })),
    };
  });
}

async function cartRoute(req: Request): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method === "GET") {
    const rows = await rest("cart_items?select=id,product_id,variant_id,quantity,created_at&order=created_at.desc",ctx.token);
    if (!Array.isArray(rows) || !rows.length) return response({cart:[]});
    const products = await productsForIds([...new Set(rows.map((x: any) => x.product_id))],ctx.token);
    const productMap = new Map(products.map((p: any) => [p.id,p]));
    const cart = rows.map((row: any) => {
      const product: any = productMap.get(row.product_id);
      if (!product) return null;
      const variant = (product.variants || []).find((v: any) => v.id === row.variant_id);
      return {
        id:row.id,productId:row.product_id,variantId:row.variant_id || "",
        quantity:Number(row.quantity || 1),size:variant?.sizeLabel || "",color:variant?.colorLabel || "",
        product:{
          id:product.id,title:product.title,price:variant?.priceOverride || product.price,
          imageUrl:product.imageUrl,storeName:product.storeName,
        },
      };
    }).filter(Boolean);
    return response({cart});
  }
  if (req.method === "POST") {
    const body = await bodyOf(req);
    const productId = String(body.productId || "");
    const variantId = String(body.variantId || "") || null;
    const quantity = Number(body.quantity || 1);
    if (!/^[0-9a-f-]{36}$/i.test(productId) || !Number.isInteger(quantity) || quantity<1 || quantity>100) {
      return fail("بيانات المنتج أو الكمية غير صحيحة.",400);
    }
    const result = await rest("rpc/add_cart_item",ctx.token,"POST",{
      p_product:productId,p_variant:variantId,p_quantity:quantity,
    });
    return response({ok:true,item:result});
  }
  if (req.method === "PATCH") {
    const body = await bodyOf(req);
    const id = String(body.id || "");
    const quantity = Number(body.quantity);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(quantity)) return fail("بيانات تحديث السلة غير صحيحة.",400);
    if (quantity <= 0) {
      await rest("cart_items?id=eq." + encodeURIComponent(id),ctx.token,"DELETE",undefined,"return=minimal");
      return response({ok:true,deleted:true});
    }
    if (quantity>100) return fail("الحد الأعلى 100 قطعة للعنصر الواحد.",400);
    await rest("cart_items?id=eq." + encodeURIComponent(id),ctx.token,"PATCH",{quantity},"return=minimal");
    return response({ok:true});
  }
  if (req.method === "DELETE") {
    const body = await bodyOf(req);
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("معرّف عنصر السلة غير صحيح.",400);
    await rest("cart_items?id=eq." + encodeURIComponent(id),ctx.token,"DELETE",undefined,"return=minimal");
    return response({ok:true});
  }
  return fail("الطريقة غير مدعومة",405);
}

async function favoritesRoute(req: Request): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method === "GET") {
    const rows = await rest("favorites?select=product_id&is_deleted=eq.false&order=created_at.desc",ctx.token);
    return response({favoriteIds:(rows || []).map((x: any) => x.product_id)});
  }
  if (req.method === "POST") {
    const body = await bodyOf(req);
    const productId = String(body.productId || "");
    if (!/^[0-9a-f-]{36}$/i.test(productId)) return fail("المنتج غير صحيح.",400);
    const rows = await rest("favorites?select=product_id,is_deleted&product_id=eq." + encodeURIComponent(productId),ctx.token);
    const existing = Array.isArray(rows) ? rows[0] : null;
    if (existing && !existing.is_deleted) {
      await rest("favorites?product_id=eq." + encodeURIComponent(productId),ctx.token,"PATCH",{is_deleted:true},"return=minimal");
    } else if (existing && existing.is_deleted) {
      await rest("favorites?product_id=eq." + encodeURIComponent(productId),ctx.token,"PATCH",{is_deleted:false},"return=minimal");
    } else {
      await rest("favorites",ctx.token,"POST",{user_id:ctx.auth.id,product_id:productId,is_deleted:false},"return=minimal");
    }
    const updated = await rest("favorites?select=product_id&is_deleted=eq.false",ctx.token);
    return response({favoriteIds:(updated || []).map((x: any) => x.product_id)});
  }
  return fail("الطريقة غير مدعومة",405);
}

async function notificationsRoute(req: Request): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method === "GET") {
    const rows = await rest("notifications?select=id,type_code,title_ar,title_en,body_ar,body_en,data,is_read,created_at&is_deleted=eq.false&order=created_at.desc&limit=100",ctx.token);
    const notifications = (rows || []).map((x: any) => ({
      id:x.id,type:x.type_code,title:x.title_ar || x.title_en || "",
      titleAr:x.title_ar || "",titleEn:x.title_en || "",
      body:x.body_ar || x.body_en || "",bodyAr:x.body_ar || "",bodyEn:x.body_en || "",
      data:x.data || {},isRead:!!x.is_read,createdAt:x.created_at,
    }));
    return response({notifications,unread:notifications.filter((x: any)=>!x.isRead).length});
  }
  if (req.method === "PATCH") {
    const body = await bodyOf(req);
    if (body.id) {
      await rest("notifications?id=eq." + encodeURIComponent(String(body.id)),ctx.token,"PATCH",{is_read:true},"return=minimal");
    } else {
      await rest("notifications?is_read=eq.false",ctx.token,"PATCH",{is_read:true},"return=minimal");
    }
    return response({ok:true});
  }
  return fail("الطريقة غير مدعومة",405);
}

function addressView(row: any) {
  const details = String(row.details || "");
  return {
    id:row.id,recipientName:row.label,phone:row.phone || "",city:row.city || "",
    district:details, addressLine:row.street || "",landmark:"",isDefault:!!row.is_default,
  };
}

async function addressesRoute(req: Request): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method === "GET") {
    const rows = await rest("addresses?select=id,label,phone,city,street,details,is_default,created_at&is_deleted=eq.false&order=is_default.desc,created_at.desc",ctx.token);
    return response({addresses:(rows || []).map(addressView)});
  }
  if (req.method === "POST" || req.method === "PATCH") {
    const body = await bodyOf(req);
    const recipientName = String(body.recipientName || "").trim();
    const phone = String(body.phone || "").trim();
    const city = String(body.city || "").trim();
    const street = String(body.addressLine || "").trim();
    const district = String(body.district || "").trim();
    const landmark = String(body.landmark || "").trim();
    if (req.method === "POST" && (recipientName.length<2 || phone.length<8 || city.length<2 || street.length<3)) {
      return fail("أكمل اسم المستلم والهاتف والمدينة والعنوان بالتفصيل.",400);
    }
    const patch: any = {
      label:recipientName,phone,city,street,
      details:[district,landmark].filter(Boolean).join("، "),
      is_default:!!body.isDefault,
    };
    if (body.action === "setDefault" && body.id) {
      patch.is_default = true;
      await rest("addresses?id=eq." + encodeURIComponent(String(body.id)),ctx.token,"PATCH",{is_default:true,updated_at:new Date().toISOString()},"return=minimal");
    } else if (req.method === "POST") {
      patch.user_id = ctx.auth.id;
      const created = await rest("addresses",ctx.token,"POST",patch,"return=representation");
      return response({address:Array.isArray(created)?addressView(created[0]):addressView(created)});
    } else {
      const id = String(body.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("معرّف العنوان غير صحيح.",400);
      delete patch.is_default;
      await rest("addresses?id=eq." + encodeURIComponent(id),ctx.token,"PATCH",patch,"return=minimal");
    }
    return response({ok:true});
  }
  if (req.method === "DELETE") {
    const body = await bodyOf(req);
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("معرّف العنوان غير صحيح.",400);
    await rest("addresses?id=eq." + encodeURIComponent(id),ctx.token,"DELETE",undefined,"return=minimal");
    return response({ok:true});
  }
  return fail("الطريقة غير مدعومة",405);
}


function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function validReceiptBytes(bytes: Uint8Array,mime: string): boolean {
  if (mime==="application/pdf") return bytes.length>5 && String.fromCharCode(...bytes.slice(0,5))==="%PDF-";
  return validImageBytes(bytes,mime);
}

async function paymentsRoute(req: Request): Promise<Response> {
  const ctx=await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method==="GET") {
    const rows=await rest("payments?select=id,order_id,payment_method,amount,currency_code,status,reference_no,proof_url,paid_at,created_at&is_deleted=eq.false&order=created_at.desc&limit=100",ctx.token);
    const payments=await Promise.all((rows||[]).map(async (p: any)=>({
      id:p.id,orderId:p.order_id,paymentMethod:p.payment_method,
      amount:Number(p.amount||0),currency:p.currency_code,status:p.status,
      referenceNo:p.reference_no || "",proofUrl:p.proof_url ? await signedStorage("payment-proofs",p.proof_url,ctx.token) : "",
      paidAt:p.paid_at,createdAt:p.created_at,
    })));
    return response({payments});
  }
  if (req.method==="POST") {
    const form=await req.formData();
    const orderId=String(form.get("orderId") || "");
    const referenceNo=String(form.get("referenceNo") || "").trim().slice(0,120);
    const file=form.get("receipt");
    if (!isValidUuid(orderId)) return fail("رقم الطلب غير صحيح.",400);
    const paymentRows=await rest(
      "payments?select=id,order_id,payment_method,amount,status,is_deleted&order_id=eq."+encodeURIComponent(orderId)
       +"&is_deleted=eq.false&status=in.(pending,awaiting_confirmation)&order=created_at.desc&limit=1",
      ctx.token,
    );
    const payment=Array.isArray(paymentRows)?paymentRows[0]:null;
    if (!payment) return fail("لا توجد دفعة معلّقة لهذا الطلب أو تم اعتمادها مسبقاً.",409);
    if (payment.payment_method==="cash_on_delivery") return fail("لا يتطلب هذا الطلب إثبات تحويل؛ طريقة الدفع هي الدفع عند الاستلام.",400);
    let proofPath="";
    if (file instanceof File) {
      if (file.size<1 || file.size>5*1024*1024) return fail("حجم الإيصال يجب ألا يتجاوز 5 ميجابايت.",400);
      const mime=file.type.toLowerCase();
      const ext=mime==="image/jpeg"?"jpg":mime==="image/png"?"png":mime==="image/webp"?"webp":mime==="application/pdf"?"pdf":"";
      if (!ext) return fail("الصيغ المدعومة للإيصال: JPG أو PNG أو WebP أو PDF.",400);
      const bytes=new Uint8Array(await file.arrayBuffer());
      if (!validReceiptBytes(bytes,mime)) return fail("محتوى الملف لا يطابق نوع الإيصال.",400);
      proofPath="orders/"+orderId+"/"+crypto.randomUUID()+"."+ext;
      await storageFetch(
        "/object/payment-proofs/"+proofPath.split("/").map(encodeURIComponent).join("/"),
        ctx.token,"POST",new Blob([bytes.slice().buffer as ArrayBuffer],{type:mime}),mime,
      );
    }
    if (!proofPath && !referenceNo) return fail("أرفق صورة الإيصال أو أدخل رقم التحويل.",400);
    const patch: Record<string,unknown>={};
    if (proofPath) patch.proof_url=proofPath;
    if (referenceNo) patch.reference_no=referenceNo;
    await rest("payments?id=eq."+encodeURIComponent(payment.id),ctx.token,"PATCH",patch,"return=minimal");
    const proofUrl=proofPath ? await signedStorage("payment-proofs",proofPath,ctx.token) : "";
    return response({ok:true,paymentId:payment.id,proofUrl,message:"تم إرسال بيانات التحويل، وهي بانتظار مراجعة واعتماد الجهة المختصة."});
  }
  if (req.method==="PATCH") {
    const body=await bodyOf(req);
    const orderId=String(body.orderId || "");
    const referenceNo=String(body.referenceNo || "").trim().slice(0,120);
    if (!isValidUuid(orderId) || !referenceNo) return fail("رقم الطلب والمرجع مطلوبان.",400);
    const rows=await rest("payments?select=id&order_id=eq."+encodeURIComponent(orderId)+"&is_deleted=eq.false&status=in.(pending,awaiting_confirmation)&limit=1",ctx.token);
    const payment=Array.isArray(rows)?rows[0]:null;
    if (!payment) return fail("لا توجد دفعة معلقة لهذا الطلب.",404);
    await rest("payments?id=eq."+encodeURIComponent(payment.id),ctx.token,"PATCH",{reference_no:referenceNo},"return=minimal");
    return response({ok:true});
  }
  return fail("الطريقة غير مدعومة",405);
}

async function returnsRoute(req: Request): Promise<Response> {
  const ctx=await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method==="GET") {
    const url=new URL(req.url);
    const [rows,reasons]=await Promise.all([
      rest("order_returns?select=id,order_id,order_item_id,customer_id,reason_code,details,quantity,status,refund_amount,handled_by,created_at,updated_at&is_deleted=eq.false&order=created_at.desc&limit=100",ctx.token),
      url.searchParams.get("catalog")==="1"
        ? rest("ref_return_reasons?select=code,name_ar,name_en&is_active=eq.true&is_deleted=eq.false&order=code",ctx.token)
        : Promise.resolve([]),
    ]);
    return response({
      returns:(rows||[]).map((r: any)=>({
        id:r.id,orderId:r.order_id,orderItemId:r.order_item_id,customerId:r.customer_id,
        reasonCode:r.reason_code,details:r.details || "",quantity:Number(r.quantity||1),
        status:r.status,refundAmount:Number(r.refund_amount||0),handledBy:r.handled_by,
        createdAt:r.created_at,updatedAt:r.updated_at,
      })),
      reasons:(reasons||[]).map((r: any)=>({code:r.code,nameAr:r.name_ar,nameEn:r.name_en || ""})),
    });
  }
  if (req.method==="POST") {
    const body=await bodyOf(req);
    const orderId=String(body.orderId || "");
    const orderItemId=String(body.orderItemId || "");
    const reasonCode=String(body.reasonCode || "other");
    const quantity=Number(body.quantity || 1);
    const details=String(body.details || "").trim().slice(0,1000);
    if (!isValidUuid(orderId) || !isValidUuid(orderItemId) || !Number.isInteger(quantity) || quantity<1 || quantity>100) {
      return fail("بيانات طلب الإرجاع غير صحيحة.",400);
    }
    const reasonRows=await rest("ref_return_reasons?select=code&code=eq."+encodeURIComponent(reasonCode)+"&is_active=eq.true&is_deleted=eq.false",ctx.token);
    if (!Array.isArray(reasonRows) || !reasonRows.length) return fail("سبب الإرجاع غير معتمد.",400);
    const created=await rest("order_returns",ctx.token,"POST",{
      order_id:orderId,order_item_id:orderItemId,customer_id:ctx.auth.id,
      reason_code:reasonCode,details,quantity,status:"requested",refund_amount:0,
      handled_by:null,is_deleted:false,
    },"return=representation");
    const row=Array.isArray(created)?created[0]:created;
    return response({ok:true,returnRequest:row},201);
  }
  if (req.method==="PATCH") {
    const body=await bodyOf(req);
    const id=String(body.id || "");
    if (!isValidUuid(id)) return fail("معرّف طلب الإرجاع غير صحيح.",400);
    if (body.action==="refund") {
      const amount=Number(body.amount);
      if (!Number.isFinite(amount) || amount<=0) return fail("مبلغ الاسترداد غير صحيح.",400);
      await rest("rpc/set_order_return_refund",ctx.token,"POST",{p_return:id,p_amount:amount});
      return response({ok:true,status:"refunded"});
    }
    const status=String(body.status || "");
    if (!["approved","rejected","received"].includes(status)) return fail("حالة طلب الإرجاع غير مسموحة.",400);
    await rest("order_returns?id=eq."+encodeURIComponent(id),ctx.token,"PATCH",{status},"return=minimal");
    return response({ok:true,status});
  }
  return fail("الطريقة غير مدعومة",405);
}

function orderView(order: any, items: any[], payment: any = null) {
  const statusMap: Record<string,string> = {
    pending:"awaiting_confirmation",confirmed:"confirmed",shipped:"shipped",
    delivered:"delivered",cancelled:"cancelled",
  };
  return {
    id:order.id,orderNumber:order.ref_code || String(order.id).slice(0,8),
    total:Number(order.total || 0),subtotal:Number(order.subtotal || 0),
    shipping:Number(order.shipping_fee || 0),discount:Number(order.discount_total || 0),
    status:statusMap[String(order.status)] || order.status,
    paymentMethod:order.payment_method,currency:order.currency_code || "YER",
    paymentId:payment?.id || "",paymentStatus:payment?.status || "pending",
    paymentReference:payment?.reference_no || "",paymentProofSubmitted:!!payment?.proof_url,
    requiresPaymentProof:order.payment_method!=="cash_on_delivery" && (payment?.status==="pending" || payment?.status==="awaiting_confirmation"),
    storeId:order.store_id,city:order.shipping_address || "",address:order.shipping_address || "",
    phone:order.phone || "",createdAt:order.created_at,
    items:items.map((it: any)=>({
      id:it.id,productId:it.product_id,title:it.product_name,
      price:Number(it.unit_price || 0),quantity:Number(it.qty || 1),storeId:it.store_id,
      variantId:it.variant_id || "",
    })),
  };
}

async function ordersRoute(req: Request, url: URL): Promise<Response> {
  const ctx = await currentUser(req);
  if (!ctx) return fail("سجّل الدخول أولاً.",401);
  if (req.method === "GET") {
    const isSeller = url.searchParams.get("scope")==="seller";
    let query = "orders?select=id,ref_code,customer_id,store_id,status,total,subtotal,shipping_fee,discount_total,payment_method,currency_code,shipping_address,phone,created_at&is_deleted=eq.false&order=created_at.desc&limit=100";
    if (isSeller) {
      const teams = await rest("rpc/list_my_store_workspaces",ctx.token,"POST",{});
      const ids = [...new Set((teams || []).filter((x: any)=>x.is_owner || (x.permissions || []).includes("orders.view") || (x.permissions || []).includes("orders.manage")).map((x: any)=>x.store_id))];
      if (!ids.length) return response({orders:[]});
      query += "&store_id=in.(" + ids.join(",") + ")";
    }
    const rows = await rest(query,ctx.token);
    const orderIds = (rows || []).map((x: any)=>x.id);
    const [items,payments] = await Promise.all([
      orderIds.length
        ? rest("order_items?select=id,order_id,product_id,variant_id,product_name,unit_price,qty,store_id&order_id=in.(" + orderIds.join(",") + ")",ctx.token)
        : Promise.resolve([]),
      orderIds.length
        ? rest("payments?select=id,order_id,payment_method,amount,status,reference_no,proof_url,paid_at&order_id=in.(" + orderIds.join(",") + ")&is_deleted=eq.false",ctx.token)
        : Promise.resolve([]),
    ]);
    const result = (rows || []).map((o: any)=>orderView(
      o,
      (items || []).filter((x: any)=>x.order_id===o.id),
      (payments || []).find((p: any)=>p.order_id===o.id) || null,
    ));
    return response({orders:result});
  }
  if (req.method === "POST") {
    const body = await bodyOf(req);
    const cart = await rest("cart_items?select=product_id,variant_id,quantity&order=created_at.asc",ctx.token);
    if (!Array.isArray(cart) || !cart.length) return fail("سلة التسوق فارغة.",400);
    const items = cart.map((x: any)=>({product_id:x.product_id,variant_id:x.variant_id,qty:Number(x.quantity)}));
    const address = [
      String(body.customerName || "").trim(),
      String(body.city || "").trim(),
      String(body.district || "").trim(),
      String(body.address || "").trim(),
      String(body.landmark || "").trim(),
    ].filter(Boolean).join("، ");
    const phone = String(body.phone || "").trim();
    if (address.length<5 || phone.length<8) return fail("أدخل عنوان التوصيل ورقم الهاتف بشكل صحيح.",400);
    const payment = String(body.paymentMethod || "cash_on_delivery");
    const shipping = String(body.shippingMethod || "standard");
    const [paymentMethodRows,shippingRows] = await Promise.all([
      rest("ref_payment_methods?select=code&code=eq."+encodeURIComponent(payment)+"&is_active=eq.true&is_deleted=eq.false"),
      rest("ref_shipping_methods?select=code&code=eq."+encodeURIComponent(shipping)+"&is_active=eq.true&is_deleted=eq.false"),
    ]);
    if (!Array.isArray(paymentMethodRows) || !paymentMethodRows.length) return fail("طريقة الدفع المختارة غير مفعّلة حالياً.",400);
    if (!Array.isArray(shippingRows) || !shippingRows.length) return fail("طريقة التوصيل المختارة غير مفعّلة حالياً.",400);
    const result = await rest("rpc/create_order_v2",ctx.token,"POST",{
      p_items:items,p_address_id:null,p_address:address,p_phone:phone,
      p_notes:String(body.customerNote || ""),p_payment_method:payment,
      p_shipping_method:shipping,p_coupon_code:null,
    });
    await rest("cart_items?user_id=eq." + encodeURIComponent(ctx.auth.id),ctx.token,"DELETE",undefined,"return=minimal");
    const created = Array.isArray(result) ? result : result ? [result] : [];
    const ids=created.map((x: any)=>x.id).filter(Boolean);
    const [paymentRows,itemRows]=ids.length
      ? await Promise.all([
          rest("payments?select=id,order_id,payment_method,amount,status,reference_no,proof_url,paid_at&order_id=in.("+ids.join(",")+")&is_deleted=eq.false",ctx.token),
          rest("order_items?select=id,order_id,product_id,variant_id,product_name,unit_price,qty,store_id&order_id=in.("+ids.join(",")+")",ctx.token),
        ])
      : [[],[]];
    return response({orders:created.map((x: any)=>orderView(
      x,(itemRows||[]).filter((it: any)=>it.order_id===x.id),
      (paymentRows||[]).find((p: any)=>p.order_id===x.id) || null
    ))},201);
  }
  if (req.method === "PATCH") {
    const body = await bodyOf(req);
    const id = String(body.id || "");
    const statusMap: Record<string,string> = {
      awaiting_confirmation:"confirmed",confirmed:"confirmed",preparing:"confirmed",
      shipped:"shipped",delivered:"delivered",cancelled:"cancelled",
    };
    const status = statusMap[String(body.status)] || String(body.status || "");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["confirmed","shipped","delivered","cancelled"].includes(status)) {
      return fail("حالة الطلب أو معرّف الطلب غير صحيح.",400);
    }
    await rest("orders?id=eq." + encodeURIComponent(id),ctx.token,"PATCH",{status},"return=minimal");
    return response({ok:true});
  }
  return fail("الطريقة غير مدعومة",405);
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
    if (path === "/api/admin") return await adminRoute(req);
    if (path === "/api/team") return await teamRoute(req,url);
    if (path === "/api/cart") return await cartRoute(req);
    if (path === "/api/favorites") return await favoritesRoute(req);
    if (path === "/api/notifications") return await notificationsRoute(req);
    if (path === "/api/addresses") return await addressesRoute(req);
    if (path === "/api/orders") return await ordersRoute(req,url);
    if (path === "/api/shipments") return await shipmentsRoute(req);
    if (path === "/api/checkout-options") return await checkoutOptionsRoute(req);
    if (path === "/api/stores") return await storesRoute(req);
    if (path === "/api/reviews") return await reviewsRoute(req);
    if (path === "/api/payments") return await paymentsRoute(req);
    if (path === "/api/returns") return await returnsRoute(req);
    if (path === "/api/profile") return await profileRoute(req);
    if (path === "/api/profile/password") return await passwordRoute(req);
    if (path === "/api/profile/avatar") return await avatarRoute(req);
    if (path === "/api/products") return await productManagementRoute(req,url);
    return fail("هذه الخدمة لم تجهز بعد في واجهة KMSVN API.",501);
  } catch (error) {
    const status = (error as any)?.status || 500;
    console.error("souqstyle-api",path,error);
    return fail(status === 401 ? "سجّل الدخول مجدداً." : "تعذر إكمال العملية حالياً.",status);
  }
}

Deno.serve(route);

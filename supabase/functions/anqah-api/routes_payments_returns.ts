// Payments and returns API for the custom app session (x-anqah-token).
// Protected database routines remain the business-rule source; this layer supplies the
// verified app user identity inside each transaction because the Edge DB connection is service-role.
import { sql } from "npm:drizzle-orm@0.45.2";
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import {
  json, fail, readBody, currentUser, getPermissions, hasPerm,
} from "./core.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROOF_BUCKET = "payment-proofs";
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

function rowsOf(result: any): any[] {
  const rows = result?.rows ?? result;
  return Array.isArray(rows) ? rows : [];
}

async function asUser<T>(userId: string, callback: (tx: any) => Promise<T>): Promise<T> {
  return await db.transaction(async (tx) => {
    await tx.execute(sql`
      select set_config('request.jwt.claim.sub', ${userId}::text, true)
    `);
    return await callback(tx);
  });
}

function storageConfig(): { base: string; key: string } {
  const base = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!key) {
    try {
      const secrets = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
      key = typeof secrets?.default === "string" ? secrets.default : "";
    } catch { /* fail closed below */ }
  }
  if (!base || !key) throw new Error("secure storage configuration unavailable");
  return { base, key };
}

function storageHeaders(key: string): Record<string, string> {
  return { apikey: key, Authorization: "Bearer " + key };
}

function proofPathValid(path: unknown, userId?: string, orderId?: string): path is string {
  if (typeof path !== "string") return false;
  const parts = path.split("/");
  if (parts.length !== 3 || !UUID_RE.test(parts[0]) || !UUID_RE.test(parts[1])) return false;
  if (userId && parts[0].toLowerCase() !== userId.toLowerCase()) return false;
  if (orderId && parts[1].toLowerCase() !== orderId.toLowerCase()) return false;
  return /^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(parts[2]);
}

async function signProofImages(proofs: any[]): Promise<any[]> {
  const candidates = proofs.map((proof) => ({ proof, path: proof.image_path }))
    .filter((entry) => proofPathValid(entry.path, undefined, String(entry.proof.order_id || "")));
  if (!candidates.length) return proofs.map((proof) => ({ ...proof, image_url: "" }));

  let config: { base: string; key: string };
  try { config = storageConfig(); }
  catch (error) {
    console.error("payment proof signing configuration unavailable", error);
    return proofs.map((proof) => ({ ...proof, image_url: "" }));
  }

  const signedByPath = new Map<string, string>();
  for (let offset = 0; offset < candidates.length; offset += 8) {
    const batch = candidates.slice(offset, offset + 8);
    await Promise.all(batch.map(async ({ path }) => {
      try {
        const encoded = path.split("/").map(encodeURIComponent).join("/");
        const response = await fetch(config.base + "/storage/v1/object/sign/" + PROOF_BUCKET + "/" + encoded, {
          method: "POST",
          headers: { ...storageHeaders(config.key), "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: 900 }),
        });
        if (!response.ok) return;
        const body = await response.json();
        const signed = body?.signedURL || body?.signedUrl || body?.signed_url || "";
        if (typeof signed !== "string" || !signed) return;
        const url = /^https?:\/\//i.test(signed)
          ? signed
          : signed.startsWith("/storage/v1/")
            ? config.base + signed
            : signed.startsWith("/object/")
              ? config.base + "/storage/v1" + signed
              : config.base + "/storage/v1/" + signed.replace(/^\/+/, "");
        signedByPath.set(path, url);
      } catch (error) {
        console.warn("payment proof image signing failed", error);
      }
    }));
  }
  return proofs.map((proof) => ({
    ...proof,
    image_url: proofPathValid(proof.image_path, undefined, String(proof.order_id || ""))
      ? signedByPath.get(proof.image_path) || ""
      : "",
  }));
}

function rpcFailure(error: unknown, fallback: string): Response {
  const e = error as any;
  const message = String(e?.message || "");
  if (e?.code === "42501" || /permission required|صلاحية|غير مخوّل|غير مصرح/i.test(message)) {
    return fail("لا تملك الصلاحية اللازمة لتنفيذ هذه العملية.", 403);
  }
  if (/not found|غير موجود|غير مرتبط/i.test(message)) return fail("لم يتم العثور على السجل المطلوب.", 404);
  if (/already|exceeds|cannot|only delivered|must be|positive|period|quantity|cancelled|سبق|أكبر|أكثر|فقط|ملغى|غير صحيح|انتهت/i.test(message)) {
    return fail("تعذر تنفيذ العملية؛ تحقق من حالة الطلب والبيانات المدخلة.", 409);
  }
  console.error("payments/returns RPC failed", e);
  return fail(fallback, 500);
}

async function uploadProofImage(user: any, req: Request): Promise<Response> {
  let form: FormData;
  try { form = await req.formData(); }
  catch { return fail("نموذج رفع الصورة غير صالح."); }

  const orderId = String(form.get("orderId") || "").trim();
  const file = form.get("file");
  if (!UUID_RE.test(orderId)) return fail("معرّف الطلب غير صحيح.");
  if (!(file instanceof File)) return fail("اختر صورة إثبات الدفع.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return fail("نوع الصورة غير مدعوم؛ استخدم JPG أو PNG أو WEBP.");
  }
  if (file.size < 1 || file.size > MAX_PROOF_BYTES) return fail("حجم صورة الإثبات يجب ألا يتجاوز 5 ميجابايت.");

  const orderResult: any = await db.execute(sql`
    select id, status
      from public.orders
     where id = ${orderId}::uuid
       and user_id = ${user.id}::uuid
     limit 1
  `);
  const order = rowsOf(orderResult)[0];
  if (!order) return fail("الطلب غير موجود.", 404);
  if (order.status === "cancelled") return fail("لا يمكن رفع إثبات دفع لطلب ملغى.", 409);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const isJpeg = file.type === "image/jpeg" && bytes.length >= 3 &&
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = file.type === "image/png" && bytes.length >= 8 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  const isWebp = file.type === "image/webp" && bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (!isJpeg && !isPng && !isWebp) return fail("محتوى الصورة لا يطابق نوع الملف.");

  // Limit stored proof images per order to avoid abandoned-upload abuse.
  const countResult: any = await db.execute(sql`
    select count(*)::int as count
      from storage.objects
     where bucket_id = ${PROOF_BUCKET}
       and name like ${user.id + "/" + orderId + "/%"}
  `);
  if (Number(rowsOf(countResult)[0]?.count || 0) >= 5) {
    return fail("وصلت إلى الحد الأقصى لصور إثبات هذا الطلب.", 409);
  }

  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
  const path = user.id + "/" + orderId + "/" + randomUUID() + "." + extension;
  try {
    const config = storageConfig();
    const encoded = path.split("/").map(encodeURIComponent).join("/");
    const response = await fetch(config.base + "/storage/v1/object/" + PROOF_BUCKET + "/" + encoded, {
      method: "POST",
      headers: {
        ...storageHeaders(config.key),
        "Content-Type": file.type,
        "Cache-Control": "3600",
        "x-upsert": "false",
      },
      body: bytes,
    });
    if (!response.ok) {
      console.error("payment proof image upload failed", response.status);
      return fail("تعذر رفع الصورة إلى التخزين الآمن.", 502);
    }
    return json({ ok: true, imagePath: path, message: "تم رفع الصورة بأمان. أكمل إرسال إثبات الدفع." });
  } catch (error) {
    console.error("payment proof image upload error", error);
    return fail("تعذر رفع الصورة إلى التخزين الآمن.", 500);
  }
}

async function paymentsGet(user: any, url: URL): Promise<Response> {
  const perms = await getPermissions(user);
  const scope = url.searchParams.get("scope") || "mine";
  try {
    if (scope === "store") {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim();
      if (!UUID_RE.test(workspaceId)) return fail("معرّف المتجر غير صحيح.");
      if (!hasPerm(perms, "orders.view", workspaceId) && !hasPerm(perms, "orders.manage", workspaceId)) {
        return fail("لا تملك صلاحية عرض إيصالات هذا المتجر.", 403);
      }
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select * from public.zy_store_payment_proofs(${workspaceId}::uuid)
      `));
      const proofs = await signProofImages(rowsOf(result));
      return json({ proofs, expiresInSeconds: 900 });
    }

    if (scope !== "mine") return fail("نطاق عرض إثباتات الدفع غير صالح.", 400);
    const orderId = url.searchParams.get("orderId");
    if (orderId && !UUID_RE.test(orderId)) return fail("معرّف الطلب غير صحيح.");
    const result = await asUser(user.id, async (tx) => await tx.execute(sql`
      select * from public.zy_my_payment_proofs(${orderId || null}::uuid)
    `));
    return json({ proofs: rowsOf(result) });
  } catch (error) {
    return rpcFailure(error, "تعذر تحميل إثباتات الدفع.");
  }
}

export async function paymentsRoute(req: Request, url: URL): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً", 401);
  if (req.method === "GET") return await paymentsGet(user, url);
  if (req.method !== "POST") return fail("الطريقة غير مدعومة", 405);

  if ((req.headers.get("content-type") || "").toLowerCase().includes("multipart/form-data")) {
    return await uploadProofImage(user, req);
  }

  const body = await readBody(req);
  const action = String(body.action || "");
  try {
    if (action === "submitProof") {
      const orderId = String(body.orderId || "").trim();
      const imagePath = String(body.imagePath || "").trim();
      const amount = Number(body.amountYer);
      const method = String(body.method || "bank_transfer");
      if (!UUID_RE.test(orderId)) return fail("معرّف الطلب غير صحيح.");
      if (!Number.isSafeInteger(amount) || amount <= 0) return fail("مبلغ إثبات الدفع يجب أن يكون رقمًا صحيحًا أكبر من صفر.");
      if (!["bank_transfer", "cash_on_delivery"].includes(method)) return fail("طريقة الدفع غير مدعومة.");
      if (!proofPathValid(imagePath, user.id, orderId)) return fail("مسار صورة الإثبات غير صالح.");
      const existsResult: any = await db.execute(sql`
        select exists(
          select 1 from storage.objects
           where bucket_id = ${PROOF_BUCKET}
             and name = ${imagePath}
        ) as image_exists
      `);
      if (rowsOf(existsResult)[0]?.image_exists !== true) return fail("لم نعثر على صورة الإثبات المرفوعة.", 404);
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select public.zy_submit_payment_proof(
          ${orderId}::uuid, ${amount}::bigint, ${method}::text,
          ${String(body.reference || "").slice(0, 120)}::text, ${imagePath}::text
        ) as message
      `));
      return json({ ok: true, message: rowsOf(result)[0]?.message || "تم إرسال إثبات الدفع." });
    }

    if (action === "reviewProof") {
      const proofId = String(body.proofId || "").trim();
      const decision = String(body.decision || "");
      if (!UUID_RE.test(proofId)) return fail("معرّف الإيصال غير صحيح.");
      if (!["approve", "reject"].includes(decision)) return fail("قرار مراجعة الإيصال غير صحيح.");
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select public.zy_review_payment_proof(
          ${proofId}::uuid, ${decision}::text, ${String(body.note || "").slice(0, 1000)}::text
        ) as message
      `));
      return json({ ok: true, message: rowsOf(result)[0]?.message || "تمت مراجعة الإيصال." });
    }

    if (action === "recordPayment") {
      const orderId = String(body.orderId || "").trim();
      const amount = Number(body.amountYer);
      const method = String(body.method || "");
      if (!UUID_RE.test(orderId)) return fail("معرّف الطلب غير صحيح.");
      if (!Number.isSafeInteger(amount) || amount <= 0) return fail("مبلغ الدفعة غير صالح.");
      if (!["cash_on_delivery", "bank_transfer", "card"].includes(method)) return fail("طريقة الدفع غير مدعومة.");
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select public.record_order_payment(
          ${orderId}::uuid, ${amount}::bigint, ${method}::text,
          ${String(body.reference || "").slice(0, 120)}::text
        ) as payment_id
      `));
      return json({ ok: true, paymentId: rowsOf(result)[0]?.payment_id || null });
    }

    return fail("إجراء دفع غير معروف.", 400);
  } catch (error) {
    return rpcFailure(error, "تعذر تنفيذ عملية الدفع.");
  }
}

async function returnsGet(user: any, url: URL): Promise<Response> {
  const perms = await getPermissions(user);
  const scope = url.searchParams.get("scope") || "mine";
  try {
    if (scope === "store") {
      const workspaceId = String(url.searchParams.get("workspaceId") || "").trim();
      if (!UUID_RE.test(workspaceId)) return fail("معرّف المتجر غير صحيح.");
      if (!hasPerm(perms, "orders.manage", workspaceId)) return fail("إدارة مرتجعات هذا المتجر تتطلب صلاحية إدارة الطلبات.", 403);
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select * from public.zy_store_returns(${workspaceId}::uuid)
      `));
      return json({ returns: rowsOf(result) });
    }

    if (scope === "all") {
      if (!hasPerm(perms, "orders.view_all") && !hasPerm(perms, "platform.orders.manage")) {
        return fail("عرض جميع المرتجعات يتطلب صلاحية المنصة.", 403);
      }
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select * from public.zy_admin_returns()
      `));
      return json({ returns: rowsOf(result) });
    }

    if (scope !== "mine") return fail("نطاق عرض المرتجعات غير صالح.", 400);
    const result = await asUser(user.id, async (tx) => await tx.execute(sql`
      select * from public.zy_my_returns()
    `));
    return json({ returns: rowsOf(result) });
  } catch (error) {
    return rpcFailure(error, "تعذر تحميل طلبات الإرجاع.");
  }
}

export async function returnsRoute(req: Request, url: URL): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً", 401);
  if (req.method === "GET") return await returnsGet(user, url);
  if (req.method !== "POST") return fail("الطريقة غير مدعومة", 405);

  const body = await readBody(req);
  const action = String(body.action || "");
  try {
    if (action === "request") {
      const orderId = String(body.orderId || "").trim();
      const reason = String(body.reason || "").trim();
      const note = String(body.customerNote || "").trim();
      const items = body.items;
      if (!UUID_RE.test(orderId)) return fail("معرّف الطلب غير صحيح.");
      if (!reason || reason.length > 300) return fail("أدخل سبب الإرجاع بحد أقصى 300 حرف.");
      if (note.length > 1000) return fail("ملاحظة الإرجاع أطول من المسموح.");
      if (!Array.isArray(items) || !items.length || items.length > 100) return fail("حدد عنصرًا واحدًا على الأقل للإرجاع.");
      for (const item of items) {
        if (!UUID_RE.test(String(item?.orderItemId || "")) || !Number.isInteger(Number(item?.quantity)) ||
            Number(item.quantity) < 1 || Number(item.quantity) > 99) {
          return fail("بيانات عنصر الإرجاع أو كميته غير صحيحة.");
        }
      }
      const payload = items.map((item: any) => ({
        order_item_id: String(item.orderItemId),
        quantity: Number(item.quantity),
      }));
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select public.request_order_return(
          ${orderId}::uuid, ${JSON.stringify(payload)}::jsonb,
          ${reason}::text, ${note}::text
        ) as return_id
      `));
      return json({ ok: true, returnId: rowsOf(result)[0]?.return_id || null });
    }

    if (action === "review") {
      const returnId = String(body.returnId || "").trim();
      const decision = String(body.decision || "").toLowerCase();
      if (!UUID_RE.test(returnId)) return fail("معرّف طلب الإرجاع غير صحيح.");
      if (!["approve", "reject"].includes(decision)) return fail("قرار مراجعة الإرجاع غير صحيح.");
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select public.zy_review_return(
          ${returnId}::uuid, ${decision}::text, ${String(body.note || "").slice(0, 1000)}::text
        ) as ok
      `));
      return json({ ok: rowsOf(result)[0]?.ok === true });
    }

    if (action === "refund") {
      const returnId = String(body.returnId || "").trim();
      const reference = String(body.reference || "").trim().slice(0, 120);
      if (!UUID_RE.test(returnId)) return fail("معرّف طلب الإرجاع غير صحيح.");
      if (!reference) return fail("مرجع عملية الاسترداد مطلوب.");
      const result = await asUser(user.id, async (tx) => await tx.execute(sql`
        select public.zy_refund_return(${returnId}::uuid, ${reference}::text) as ok
      `));
      return json({ ok: rowsOf(result)[0]?.ok === true });
    }

    return fail("إجراء إرجاع غير معروف.", 400);
  } catch (error) {
    return rpcFailure(error, "تعذر تنفيذ عملية الإرجاع.");
  }
}

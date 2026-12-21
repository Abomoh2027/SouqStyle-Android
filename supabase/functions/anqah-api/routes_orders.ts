// Orders: listing by scope, coupon validation, checkout (per-store orders), status updates.
import { eq, desc, inArray, sql, and, gte } from "npm:drizzle-orm@0.45.2";
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import * as s from "./schema.ts";
import {
  json, fail, readBody, currentUser, getPermissions, hasPerm, audit, trialInfo, mapOrder,
  ORDER_STATUS_IDS, ORDER_LABELS,
} from "./core.ts";

async function enrichOrders(list: any[]) {
  const out: any[] = [];
  for (const o of list) {
    const items = await db.select().from(s.orderItems).where(eq(s.orderItems.orderId, o.id));
    out.push(mapOrder(o, items));
  }
  return out;
}

type CouponCheck =
  | { ok: false; message: string }
  | { ok: true; coupon: any; discountYer: number; discountPercent: number };

async function validateCoupon(code: string, storeId: string, subtotal: number): Promise<CouponCheck> {
  const rows = await db.select().from(s.coupons).where(eq(s.coupons.code, code.toUpperCase())).limit(5);
  const c: any = rows.find((x) => !x.workspaceId || x.workspaceId === storeId);
  if (!c) return { ok: false, message: "كود الخصم غير صحيح لهذا المتجر" };
  const now = new Date();
  if (!c.isActive) return { ok: false, message: "كود الخصم غير نشط" };
  if (c.startsAt && new Date(c.startsAt) > now) return { ok: false, message: "لم يبدأ كود الخصم بعد" };
  if (c.endsAt && new Date(c.endsAt) < now) return { ok: false, message: "انتهت صلاحية كود الخصم" };
  if (c.usageLimit && c.usedCount >= c.usageLimit) return { ok: false, message: "تم استنفاد استخدام كود الخصم" };
  if (c.minSubtotalYer && subtotal < Number(c.minSubtotalYer)) {
    return { ok: false, message: `الحد الأدنى للطلب بهذا الكود ${Number(c.minSubtotalYer).toLocaleString("en-US")} ر.ي` };
  }
  let discount = Math.round(subtotal * Number(c.discountPercent) / 100);
  if (c.maxDiscountYer) discount = Math.min(discount, Number(c.maxDiscountYer));
  return { ok: true, coupon: c, discountYer: discount, discountPercent: Number(c.discountPercent) };
}

export async function ordersRoute(req: Request, url: URL): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً", 401);
  if (req.method === "GET") return ordersGet(user, url);
  if (req.method === "POST") return ordersPost(user, req);
  if (req.method === "PATCH") return ordersPatch(user, req);
  return fail("الطريقة غير مدعومة", 405);
}

async function ordersGet(user: any, url: URL): Promise<Response> {
  const coupon = url.searchParams.get("coupon");
  if (coupon) {
    const r = await validateCoupon(coupon, url.searchParams.get("storeId") || "", Number(url.searchParams.get("subtotal") || 0));
    return json(r.ok ? { ok: true, discountYer: r.discountYer, discountPercent: r.discountPercent } : { ok: false, message: r.message });
  }

  const scope = url.searchParams.get("scope");
  const perms = await getPermissions(user);

  if (scope === "all") {
    if (!hasPerm(perms, "orders.view_all") && !hasPerm(perms, "platform.orders.manage")) return fail("تتطلب هذه القائمة صلاحية عرض كل الطلبات", 403);
    const list = await db.select().from(s.orders).orderBy(desc(s.orders.createdAt)).limit(100);
    return json({ orders: await enrichOrders(list) });
  }

  if (scope === "seller") {
    const wid = url.searchParams.get("workspaceId");
    if (wid) {
      if (!hasPerm(perms, "orders.view", wid)) return fail("لا تملك صلاحية عرض طلبات هذا المتجر", 403);
      const list = await db.select().from(s.orders).where(eq(s.orders.storeId, wid)).orderBy(desc(s.orders.createdAt)).limit(100);
      return json({ orders: await enrichOrders(list) });
    }
    const wsIds = [...new Set([
      ...(user.primaryWorkspaceId ? [user.primaryWorkspaceId] : []),
      ...perms.memberships.map((m: any) => m.workspaceId),
    ])] as string[];
    const allowed = wsIds.filter((id) => hasPerm(perms, "orders.view", id));
    if (!allowed.length) return json({ orders: [] });
    const list = await db.select().from(s.orders).where(inArray(s.orders.storeId, allowed)).orderBy(desc(s.orders.createdAt)).limit(100);
    return json({ orders: await enrichOrders(list) });
  }

  const list = await db.select().from(s.orders).where(eq(s.orders.userId, user.id)).orderBy(desc(s.orders.createdAt));
  return json({ orders: await enrichOrders(list) });
}

async function ordersPost(user: any, req: Request): Promise<Response> {
  const b = await readBody(req);
  if (!String(b.phone || "").trim() || !String(b.city || "").trim() || !String(b.address || "").trim()) {
    return fail("أكمل رقم الجوال والمدينة والعنوان");
  }

  const audits: any[] = [];
  try {
    const created = await db.transaction(async (tx) => {
      const cart = await tx.select().from(s.cartItems)
        .where(eq(s.cartItems.userId, user.id))
        .for("update");
      if (!cart.length) throw new Error("CHECKOUT: سلتك فارغة");

      const groups = new Map<string, { p: any; it: any }[]>();
      for (const it of cart) {
        const [p] = await tx.select().from(s.products)
          .where(eq(s.products.id, it.productId))
          .limit(1)
          .for("update");
        if (!p || !p.isPublished || !p.storeId) {
          throw new Error("CHECKOUT: أحد المنتجات لم يعد متاحاً للشراء. حدّث السلة وحاول مجدداً.");
        }
        if (!groups.has(p.storeId)) groups.set(p.storeId, []);
        groups.get(p.storeId)!.push({ p, it });
      }
      if (!groups.size) throw new Error("CHECKOUT: لا توجد منتجات صالحة في السلة");

      const createdOrders: any[] = [];
      for (const [storeId, lines] of groups.entries()) {
        const [ws] = await tx.select().from(s.workspaces)
          .where(eq(s.workspaces.id, storeId)).limit(1);
        if (!ws || ws.workspaceType !== "store" || ws.status !== "active") {
          throw new Error("CHECKOUT: أحد المتاجر غير نشط حالياً ولا يمكن إتمام الطلب منه.");
        }

        const subtotal = lines.reduce((sum, line) => {
          const price = Number(line.p.priceYer);
          const qty = Number(line.it.quantity);
          if (!Number.isSafeInteger(price) || price <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 99) {
            throw new Error("CHECKOUT: توجد بيانات سعر أو كمية غير صحيحة في السلة.");
          }
          return sum + price * qty;
        }, 0);
        if (!Number.isSafeInteger(subtotal) || subtotal <= 0) {
          throw new Error("CHECKOUT: إجمالي الطلب غير صالح.");
        }

        let discount = 0;
        let applied: any = null;
        if (b.couponCode) {
          const normalizedCode = String(b.couponCode).trim().toUpperCase();
          const couponRows = await tx.select().from(s.coupons)
            .where(eq(s.coupons.code, normalizedCode))
            .for("update");
          const c: any = couponRows.find((row: any) => row.workspaceId === storeId) ?? couponRows.find((row: any) => row.workspaceId == null);
          if (!c) throw new Error("CHECKOUT: كود الخصم غير صحيح لهذا المتجر");
          const now = new Date();
          if (!c.isActive) throw new Error("CHECKOUT: كود الخصم غير نشط");
          if (c.startsAt && new Date(c.startsAt) > now) throw new Error("CHECKOUT: لم يبدأ كود الخصم بعد");
          if (c.endsAt && new Date(c.endsAt) < now) throw new Error("CHECKOUT: انتهت صلاحية كود الخصم");
          if (c.usageLimit !== null && c.usageLimit !== undefined && c.usedCount >= c.usageLimit) {
            throw new Error("CHECKOUT: تم استنفاد استخدام كود الخصم");
          }
          if (c.minSubtotalYer && subtotal < Number(c.minSubtotalYer)) {
            throw new Error("CHECKOUT: قيمة المشتريات أقل من الحد الأدنى لهذا الكوبون");
          }
          discount = Math.round(subtotal * Number(c.discountPercent) / 100);
          if (c.maxDiscountYer) discount = Math.min(discount, Number(c.maxDiscountYer));
          discount = Math.min(discount, subtotal);
          applied = c;
        }

        const net = subtotal - discount;
        const [shippingRow] = await tx.select({
          quote: sql<any>`private.shipping_quote(${storeId}::uuid, ${String(b.city).trim()}, ${net}::bigint, ${String(b.district || "").trim()})`
        }).from(s.workspaces).where(eq(s.workspaces.id, storeId)).limit(1);
        let shippingQuote: any = shippingRow?.quote ?? {};
        if (typeof shippingQuote === "string") {
          try { shippingQuote = JSON.parse(shippingQuote); } catch { shippingQuote = {}; }
        }
        const shipping = Number(shippingQuote?.fee_yer ?? 0);
        if (!Number.isSafeInteger(shipping) || shipping < 0) {
          throw new Error("CHECKOUT: تعذر حساب رسوم التوصيل لهذا المتجر.");
        }

        const orderNumber = "ANQ-" + randomUUID().slice(0, 8).toUpperCase();
        const [ord] = await tx.insert(s.orders).values({
          orderNumber,
          userId: user.id,
          storeId,
          status: "awaiting_confirmation",
          paymentMethod: b.paymentMethod === "card" ? "card" : "cash_on_delivery",
          currency: "YER",
          subtotalYer: subtotal,
          shippingYer: shipping,
          totalYer: net + shipping,
          discountYer: discount,
          couponCode: applied ? String(b.couponCode).trim().toUpperCase() : null,
          customerNote: String(b.customerNote || "").slice(0, 1000),
          shippingAddress: {
            name: String(b.customerName || user.displayName || "").trim(),
            phone: String(b.phone).trim(),
            city: String(b.city).trim(),
            district: String(b.district || "").trim(),
            address: String(b.address).trim(),
            landmark: String(b.landmark || "").trim(),
          },
        }).returning();

        if (applied) {
          await tx.update(s.coupons)
            .set({ usedCount: sql`${s.coupons.usedCount} + 1` })
            .where(eq(s.coupons.id, applied.id));
          await tx.insert(s.couponRedemptions).values({
            couponId: applied.id,
            workspaceId: storeId,
            orderId: ord.id,
            userId: user.id,
            discountYer: discount,
          });
        }

        for (const { p, it } of lines) {
          const qty = Number(it.quantity);
          const variantId: string | null = it.variantId || null;
          let variantLabel = "";

          if (variantId) {
            const [variant] = await tx.update(s.productVariants)
              .set({ stockQuantity: sql`${s.productVariants.stockQuantity} - ${qty}` })
              .where(and(
                eq(s.productVariants.id, variantId),
                eq(s.productVariants.productId, p.id),
                eq(s.productVariants.isActive, true),
                gte(s.productVariants.stockQuantity, qty),
              ))
              .returning({
                id: s.productVariants.id,
                sizeLabel: s.productVariants.sizeLabel,
                colorLabel: s.productVariants.colorLabel,
              });
            if (!variant) {
              throw new Error("CHECKOUT: المقاس أو اللون المختار غير متوفر بالكمية المطلوبة للمنتج «" + p.nameAr + "».");
            }
            variantLabel = [variant.colorLabel || it.colorLabel, variant.sizeLabel || it.sizeLabel].filter(Boolean).join(" / ");
          } else {
            const [existingVariant] = await tx.select({ id: s.productVariants.id })
              .from(s.productVariants)
              .where(eq(s.productVariants.productId, p.id))
              .limit(1);
            if (existingVariant) {
              throw new Error("CHECKOUT: اختر المقاس واللون للمنتج «" + p.nameAr + "» قبل إتمام الطلب.");
            }
            const [stockUpdate] = await tx.update(s.products)
              .set({ stockQuantity: sql`${s.products.stockQuantity} - ${qty}`, updatedAt: new Date() })
              .where(and(
                eq(s.products.id, p.id),
                eq(s.products.storeId, storeId),
                eq(s.products.isPublished, true),
                gte(s.products.stockQuantity, qty),
              ))
              .returning({ stockQuantity: s.products.stockQuantity });
            if (!stockUpdate) {
              throw new Error("CHECKOUT: المخزون لا يكفي للمنتج «" + p.nameAr + "».");
            }
          }

          await tx.insert(s.orderItems).values({
            orderId: ord.id,
            productId: p.id,
            variantId,
            productNameAr: p.nameAr,
            imageUrl: p.images?.[0] || "",
            variantLabel,
            unitPriceYer: Number(p.priceYer),
            quantity: qty,
            storeId,
          });
        }

        const tInfo = trialInfo(ws);
        const percent = Number(ws.commissionPercent ?? 1);
        const commission = tInfo.inTrial ? 0 : Math.round(net * percent / 100);
        const items = await tx.select().from(s.orderItems).where(eq(s.orderItems.orderId, ord.id));
        createdOrders.push(mapOrder(ord, items));
        audits.push({
          orderId: ord.id,
          orderNumber,
          storeId,
          subtotal,
          duringTrial: tInfo.inTrial,
          commission,
          shipping,
          freeShipping: shippingQuote?.free === true,
        });
      }

      await tx.delete(s.cartItems).where(eq(s.cartItems.userId, user.id));
      return createdOrders;
    });

    for (const item of audits) {
      await audit(user.id, "order.created", "order", item.orderId, {
        orderNumber: item.orderNumber,
        storeId: item.storeId,
        subtotal: item.subtotal,
        shipping: item.shipping,
        duringTrial: item.duringTrial,
        commission: item.commission,
        freeShipping: item.freeShipping,
      }, item.storeId);
    }
    return json({ orders: created, order: created[0] });
  } catch (error) {
    const message = String((error as Error)?.message || error || "");
    if (message.startsWith("CHECKOUT:")) return fail(message.slice("CHECKOUT:".length).trim(), 409);
    console.error("checkout transaction failed", message);
    return fail("تعذر إتمام الطلب بسبب تعارض في المخزون أو الاتصال. لم يتم خصم أي كمية؛ حدّث السلة وحاول مجدداً.", 409);
  }
}

async function ordersPatch(user: any, req: Request): Promise<Response> {
  const b = await readBody(req);
  if (!ORDER_STATUS_IDS.includes(b.status)) return fail("حالة غير صحيحة");
  if (!b.id) return fail("معرّف الطلب مطلوب");

  const [existing] = await db.select().from(s.orders).where(eq(s.orders.id, b.id)).limit(1);
  if (!existing) return fail("الطلب غير موجود", 404);

  const perms = await getPermissions(user);
  const canManage = hasPerm(perms, "orders.manage", existing.storeId || undefined);
  const isOwner = existing.userId === user.id;
  if (!canManage && !isOwner) return fail("ليس لديك صلاحية تغيير حالة هذا الطلب", 403);

  if (existing.status === b.status) return json({ order: existing, unchanged: true });

  // Only forward transitions are allowed. Cancellation after dispatch/delivery would
  // incorrectly restock goods that may already be with the customer.
  const transitions: Record<string, string[]> = {
    awaiting_confirmation: ["confirmed", "cancelled"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: [],
  };
  if (!(transitions[existing.status] || []).includes(b.status)) {
    return fail("لا يمكن نقل الطلب من «" + (ORDER_LABELS[existing.status] || existing.status) +
      "» إلى «" + (ORDER_LABELS[b.status] || b.status) + "». راجع تسلسل حالات الطلب.", 409);
  }

  if (!canManage) {
    const customerMayCancel = b.status === "cancelled" &&
      ["awaiting_confirmation"].includes(existing.status);
    if (!isOwner || !customerMayCancel) {
      return fail("يمكنك إلغاء الطلب قبل بدء التجهيز فقط. تواصل مع المتجر لطلب المساعدة.", 403);
    }
  }

  // Compare-and-set prevents two staff members from overwriting a concurrent state change.
  const [row] = await db.transaction(async (tx) => {
    // The Edge connection uses the service role. Set the verified app-session identity
    // locally for this transaction so order/restock triggers attribute events correctly.
    await tx.execute(sql`
      select set_config('request.jwt.claim.sub', ${user.id}::text, true)
    `);
    return await tx.update(s.orders)
      .set({ status: b.status, updatedAt: new Date() })
      .where(and(eq(s.orders.id, b.id), eq(s.orders.status, existing.status)))
      .returning();
  });
  if (!row) return fail("تم تحديث الطلب من مستخدم آخر. حدّث الصفحة وحاول مجدداً.", 409);

  await audit(user.id, "order.status_changed", "order", b.id, {
    from: existing.status,
    to: b.status,
    note: String(b.note || "").slice(0, 500),
  }, existing.storeId);
  return json({ order: row });
}

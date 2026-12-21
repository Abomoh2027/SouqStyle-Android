// Public + customer routes: auth, products, cart, favorites, reviews, notifications.
import { eq, and, desc, inArray, isNull, ilike, or, sql } from "npm:drizzle-orm@0.45.2";
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import * as s from "./schema.ts";
import {
  json, fail, readBody, tokenOf, currentUser, createSession, destroySession, createProfile, audit, notify,
  getPermissions, hasPerm, publicUser, verifyPassword, hashPassword, dummyPasswordWork,
  clientIp, loginRetryAfter, recordLoginFailure, clearLoginFailures, LOGIN_LIMIT_PER_EMAIL, LOGIN_LIMIT_PER_IP, enrichProducts, DEMO_EMAILS,
  defaultSlugForMain, slugsForMain, uploadReviewImages, signReviewImagePaths, deleteReviewImagePaths,
  uploadProductImages, deleteProductMediaPaths,
} from "./core.ts";

const COLORS = ["#9D2C4A", "#0F766E", "#B45309", "#0369A1", "#BE185D", "#7C3AED", "#111827"];

const PRODUCT_TYPE_IDS = [
  "clothing", "shoes", "bags", "accessories", "perfumes", "beauty",
  "skincare", "haircare", "beauty_tools", "home_furnishings", "home_essentials",
];

function resolveProductType(explicit: unknown, categorySlug: string, mainCategory: string): string | null {
  const requested = String(explicit || "").trim().toLowerCase();
  if (requested) return PRODUCT_TYPE_IDS.includes(requested) ? requested : null;

  const slug = String(categorySlug || "").trim().toLowerCase();
  if (slug === "perfumes" || /perfume|fragrance|عطر/.test(slug)) return "perfumes";
  if (slug === "makeup" || /makeup|cosmetic/.test(slug)) return "beauty";
  if (slug === "skincare" || /skin-care/.test(slug)) return "skincare";
  if (slug === "haircare" || /hair-care/.test(slug)) return "haircare";
  if (slug === "health-beauty") return "beauty_tools";
  if (/shoe|slipper/.test(slug)) return "shoes";
  if (/bag|wallet|backpack|handbag|luggage|suitcase/.test(slug)) return "bags";
  if (/accessor|watch|jewel/.test(slug)) return "accessories";
  if (/furnish|furniture|bedding|bed-linen|curtain|rug|carpet|sofa|mattress/.test(slug)) return "home_furnishings";
  if (/home|kitchen|household|tableware|cleaning|storage|decor/.test(slug)) return "home_essentials";

  const main = String(mainCategory || "").trim().toLowerCase();
  if (main === "shoes") return "shoes";
  if (main === "bags") return "bags";
  if (main === "accessories") return "accessories";
  if (main === "cosmetics") return "beauty_tools";
  if (main === "furnishings") return "home_furnishings";
  if (main === "home") return "home_essentials";
  if (main === "clothes" || main === "clothing") return "clothing";
  return null;
}

/* ======================= auth ======================= */
export async function authRoute(req: Request): Promise<Response> {
  if (req.method === "GET") {
    const user = await currentUser(req);
    if (!user) return json({ user: null });
    return json({ user: await publicUser(user, await getPermissions(user)) });
  }
  if (req.method !== "POST") return fail("الطريقة غير مدعومة", 405);

  const body = await readBody(req);
  const action = String(body.action || "");

  if (action === "logout") {
    await destroySession(tokenOf(req));
    return json({ ok: true });
  }

  if (DEMO_EMAILS[action]) {
    // Privileged demo accounts (merchant / admin / developer) are disabled unless explicitly enabled by a secret.
    if (action !== "demo" && Deno.env.get("ALLOW_PRIVILEGED_DEMO") !== "true") {
      return fail("حسابات العرض الإدارية معطّلة", 403);
    }
    const [user] = await db.select().from(s.profiles).where(eq(s.profiles.email, DEMO_EMAILS[action])).limit(1);
    if (!user) return fail("تعذّر تجهيز الحساب التجريبي", 500);
    const token = await createSession(user.id);
    await audit(user.id, "auth.demo_login", "profile", user.id, { role: user.role });
    return json({ user: await publicUser(user, await getPermissions(user)), token });
  }

  if (action === "signup") {
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const phone = String(body.phone || "").trim();
    const phoneDigits = phone.replace(/\D/g, "");
    const wantSeller = body.role === "seller" || body.role === "merchant";
    if (name.length < 2 || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < 8 || password.length > 128 || !/^[+0-9()\-\s]{8,24}$/.test(phone) ||
        phoneDigits.length < 8 || phoneDigits.length > 15) {
      return fail("أدخل الاسم والبريد ورقم الهاتف مع مفتاح الدولة، واجعل كلمة المرور 8 أحرف على الأقل.");
    }
    const existing = await db.select({ id: s.profiles.id }).from(s.profiles).where(eq(s.profiles.email, email)).limit(1);
    if (existing.length) return fail("يوجد حساب بهذا البريد مسبقاً. جرّب تسجيل الدخول", 409);

    const user = await createProfile({
      name, email, password, phone,
      role: wantSeller ? "merchant" : "customer",
      accountType: wantSeller ? "merchant" : "individual",
      accountStatus: wantSeller ? "pending" : "active",
      avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)],
    });

    if (wantSeller) {
      const storeName = String(body.storeName || "").trim() || `${name} ستور`;
      const [ws] = await db.insert(s.workspaces).values({
        name: storeName, slug: "store-" + user.id.slice(0, 8), workspaceType: "store", status: "pending",
        ownerUserId: user.id, commissionPercent: 1, metadata: { desc: "متجر جديد بانتظار الاعتماد" },
      }).returning();
      await db.update(s.profiles).set({ primaryWorkspaceId: ws.id }).where(eq(s.profiles.id, user.id));
      await db.insert(s.workspaceMembers).values({ workspaceId: ws.id, userId: user.id, memberRole: "owner", status: "pending", invitedBy: user.id });
      await db.insert(s.accountRequests).values({
        userId: user.id, requestedRole: "merchant", workspaceId: ws.id, fullName: name, phone,
        note: "طلب فتح متجر جديد — بانتظار اعتماد مدير النظام لبدء فترة التجربة (30 يوماً بدون عمولة)",
      });
      await audit(user.id, "merchant.requested", "workspace", ws.id, { storeName });
    }

    await audit(user.id, "auth.signup", "profile", user.id, {
      role: user.role,
      accountType: user.accountType,
      phoneProvided: !!phone,
    });
    const token = await createSession(user.id);
    const [fresh] = await db.select().from(s.profiles).where(eq(s.profiles.id, user.id)).limit(1);
    const u = fresh || user;
    return json({ user: await publicUser(u, await getPermissions(u)), token });
  }

  if (action === "login") {
    const email = String(body.email || "").trim().toLowerCase().slice(0, 254);
    const password = String(body.password || "").slice(0, 200);
    const emailKey = "e:" + email;
    const ipKey = "i:" + clientIp(req);
    const wait = Math.max(await loginRetryAfter(emailKey, LOGIN_LIMIT_PER_EMAIL), await loginRetryAfter(ipKey, LOGIN_LIMIT_PER_IP));
    if (wait > 0) {
      const res = fail(`محاولات دخول كثيرة. أعد المحاولة بعد ${Math.ceil(wait / 60)} دقيقة`, 429);
      res.headers.set("Retry-After", String(wait));
      return res;
    }
    const [user] = await db.select().from(s.profiles).where(eq(s.profiles.email, email)).limit(1);
    if (!user) await dummyPasswordWork(password);
    const check = await verifyPassword(password, user?.passwordHash);
    if (!user || !check.ok) {
      await Promise.all([recordLoginFailure(emailKey), recordLoginFailure(ipKey)]);
      return fail("البريد أو كلمة المرور غير صحيحة. جرّب الحسابات التجريبية بالأسفل", 401);
    }
    await clearLoginFailures(emailKey);
    if (check.needsUpgrade) {
      // transparent upgrade: legacy SHA-256 (or lower iteration count) -> current PBKDF2 hash
      await db.update(s.profiles).set({ passwordHash: await hashPassword(password) }).where(eq(s.profiles.id, user.id));
    }
    if (user.accountStatus === "suspended" || user.accountStatus === "deleted") {
      return fail("هذا الحساب موقوف مؤقتاً. تواصل مع إدارة أناقة", 403);
    }
    const token = await createSession(user.id);
    await audit(user.id, "auth.login", "profile", user.id, { role: user.role });
    return json({ user: await publicUser(user, await getPermissions(user)), token });
  }

  return fail("إجراء غير معروف", 400);
}

/* ======================= products ======================= */
export async function productsRoute(req: Request, url: URL): Promise<Response> {
  if (req.method === "GET") {
    if (url.searchParams.get("inventoryReport") === "1") {
      const reportUser = await currentUser(req);
      if (!reportUser) return fail("سجّل الدخول أولاً", 401);

      const workspaceId = String(url.searchParams.get("workspaceId") || reportUser.primaryWorkspaceId || "");
      if (!workspaceId) return fail("حدد المتجر المطلوب فحص مخزونه", 400);

      const permissions = await getPermissions(reportUser);
      if (!hasPerm(permissions, "inventory.view", workspaceId)) {
        return fail("لا تملك صلاحية عرض فروقات المخزون لهذا المتجر", 403);
      }

      const [workspace] = await db.select({
        id: s.workspaces.id,
        workspaceType: s.workspaces.workspaceType,
      }).from(s.workspaces)
        .where(eq(s.workspaces.id, workspaceId))
        .limit(1);
      if (!workspace || workspace.workspaceType !== "store") {
        return fail("المتجر غير موجود", 404);
      }

      const discrepancies = await db.transaction(async (tx) => {
        await tx.execute(sql`
          select set_config('request.jwt.claim.sub', ${reportUser.id}::text, true)
        `);
        const result: any = await tx.execute(sql`
          select product_id, variant_id, product_name, variant_label,
                 catalog_stock, branch_stock
            from public.inventory_discrepancies(${workspaceId}::uuid)
           order by product_name, variant_label
        `);
        return result?.rows ?? result;
      });

      return json({
        workspaceId,
        count: discrepancies?.length || 0,
        discrepancies: discrepancies || [],
      });
    }

    const id = url.searchParams.get("id");
    const storeSlug = url.searchParams.get("store");
    const mainCat = url.searchParams.get("main");

    if (id) {
      const rows = await db.select().from(s.products).where(eq(s.products.id, id)).limit(1);
      const product = rows[0];
      if (!product) return fail("المنتج غير موجود", 404);

      // The Edge Function uses a privileged database connection; enforce the
      // same visibility rules explicitly instead of relying on table RLS.
      const [store] = await db.select({
        id: s.workspaces.id,
        status: s.workspaces.status,
        workspaceType: s.workspaces.workspaceType,
      }).from(s.workspaces).where(eq(s.workspaces.id, product.storeId)).limit(1);
      const viewer = await currentUser(req);
      const viewerPerms = viewer ? await getPermissions(viewer) : null;
      const isPubliclyVisible = !!product.isPublished &&
        store?.workspaceType === "store" && store.status === "active";
      const canViewPrivateProduct = !!viewer && !!store && (
        hasPerm(viewerPerms, "products.view", store.id) ||
        hasPerm(viewerPerms, "products.moderate")
      );
      if (!isPubliclyVisible && !canViewPrivateProduct) {
        return fail("المنتج غير موجود", 404);
      }

      // Store staff may see published reviews only. Unpublished reviews are
      // reserved for platform moderators/developers.
      const canModerateReviews = !!viewer && hasPerm(viewerPerms, "products.moderate");
      const revs = canModerateReviews
        ? await db.select().from(s.reviews)
            .where(eq(s.reviews.productId, id))
            .orderBy(desc(s.reviews.createdAt))
        : await db.select().from(s.reviews)
            .where(and(eq(s.reviews.productId, id), eq(s.reviews.isPublished, true)))
            .orderBy(desc(s.reviews.createdAt));
      const reviewerIds = [...new Set(revs.map((r) => r.userId).filter(Boolean))] as string[];
      const reviewers = reviewerIds.length ? await db.select().from(s.profiles).where(inArray(s.profiles.id, reviewerIds)) : [];
      const nameOf = new Map(reviewers.map((p) => [p.id, p.displayName]));
      const reviewImageGroups = revs.map((review) => Array.isArray(review.images) ? review.images.slice(0, 3) : []);
      const signedReviewImages = await signReviewImagePaths(reviewImageGroups.flat());
      let signedOffset = 0;
      const reviewItems = revs.map((review, index) => {
        const imageCount = reviewImageGroups[index].length;
        const images = signedReviewImages.slice(signedOffset, signedOffset + imageCount).filter(Boolean);
        signedOffset += imageCount;
        return {
          id: review.id, userName: nameOf.get(review.userId as string) || "عميلة",
          rating: review.rating, comment: review.reviewText, images, createdAt: review.createdAt,
          isMine: !!viewer && review.userId === viewer.id,
          canReport: !!viewer && review.userId !== viewer.id && !!review.isPublished,
        };
      });
      const [mapped] = await enrichProducts(rows);
      return json({ product: mapped, reviews: reviewItems });
    }

    // The Edge Function connection bypasses RLS; enforce public visibility and
    // apply store/category/search filters in SQL before loading product rows.
    const searchTerm = String(url.searchParams.get("q") || "").trim().slice(0, 100);
    const activeStores = await db.select({ id: s.workspaces.id })
      .from(s.workspaces)
      .where(and(
        eq(s.workspaces.workspaceType, "store"),
        eq(s.workspaces.status, "active"),
      ));
    const activeStoreIds = activeStores.map((store) => store.id);
    const filters = [
      eq(s.products.isPublished, true),
      inArray(s.products.storeId, activeStoreIds),
    ];
    let hasNoMatch = activeStoreIds.length === 0;

    if (storeSlug) {
      const [ws] = await db.select({ id: s.workspaces.id })
        .from(s.workspaces)
        .where(and(
          eq(s.workspaces.slug, storeSlug),
          eq(s.workspaces.workspaceType, "store"),
          eq(s.workspaces.status, "active"),
        ))
        .limit(1);
      if (ws) filters.push(eq(s.products.storeId, ws.id));
      else hasNoMatch = true;
    }

    if (mainCat && mainCat !== "all") {
      const slugs = slugsForMain(mainCat);
      const cats = slugs.length
        ? await db.select({ id: s.categories.id }).from(s.categories)
            .where(and(
              inArray(s.categories.slug, slugs),
              eq(s.categories.isActive, true),
              isNull(s.categories.deletedAt),
            ))
        : [];
      const categoryIds = cats.map((category) => category.id);
      if (categoryIds.length) filters.push(inArray(s.products.categoryId, categoryIds));
      else hasNoMatch = true;
    }

    if (searchTerm) {
      // Escape ILIKE wildcards so user text is treated as a literal substring.
      const escapedTerm = searchTerm.replace(/[\\%_]/g, "\\\\    // The Edge Function connection bypasses RLS; include only published
    // products belonging to active store workspaces in the public catalogue.
    const activeStores = await db.select({ id: s.workspaces.id })
      .from(s.workspaces)
      .where(and(
        eq(s.workspaces.workspaceType, "store"),
        eq(s.workspaces.status, "active"),
      ));
    const activeStoreIds = activeStores.map((store) => store.id);
    let rows = activeStoreIds.length
      ? await db.select().from(s.products)
          .where(and(eq(s.products.isPublished, true), inArray(s.products.storeId, activeStoreIds)))
          .orderBy(desc(s.products.createdAt))
      : [];
    if (storeSlug) {
      const [ws] = await db.select().from(s.workspaces)
        .where(and(
          eq(s.workspaces.slug, storeSlug),
          eq(s.workspaces.workspaceType, "store"),
          eq(s.workspaces.status, "active"),
        ))
        .limit(1);
      rows = ws ? rows.filter((r) => r.storeId === ws.id) : [];
    }
    if (mainCat && mainCat !== "all") {
      const slugs = slugsForMain(mainCat);
      const cats = slugs.length ? await db.select().from(s.categories).where(inArray(s.categories.slug, slugs)) : [];
      const ids = new Set(cats.map((c) => c.id));
      rows = rows.filter((r) => ids.has(r.categoryId));
    }
    const products = await enrichProducts(rows);");
      const pattern = `%${escapedTerm}%`;
      const [matchingStores, matchingCategories] = await Promise.all([
        db.select({ id: s.workspaces.id }).from(s.workspaces)
          .where(and(
            eq(s.workspaces.workspaceType, "store"),
            eq(s.workspaces.status, "active"),
            ilike(s.workspaces.name, pattern),
          )),
        db.select({ id: s.categories.id }).from(s.categories)
          .where(and(
            eq(s.categories.isActive, true),
            isNull(s.categories.deletedAt),
            or(
              ilike(s.categories.nameAr, pattern),
              ilike(s.categories.name, pattern),
            ),
          )),
      ]);
      const searchFilters = [
        ilike(s.products.nameAr, pattern),
        ilike(s.products.descriptionAr, pattern),
        ilike(s.products.brand, pattern),
      ];
      const matchingStoreIds = matchingStores.map((store) => store.id);
      const matchingCategoryIds = matchingCategories.map((category) => category.id);
      if (matchingStoreIds.length) searchFilters.push(inArray(s.products.storeId, matchingStoreIds));
      if (matchingCategoryIds.length) searchFilters.push(inArray(s.products.categoryId, matchingCategoryIds));
      filters.push(or(...searchFilters)!);
    }

    const rows = !hasNoMatch
      ? await db.select().from(s.products)
          .where(and(...filters))
          .orderBy(desc(s.products.createdAt))
      : [];
    const products = await enrichProducts(rows);
    const stores = await db.select().from(s.workspaces)
      .where(and(
        eq(s.workspaces.workspaceType, "store"),
        eq(s.workspaces.status, "active"),
      ))
      .orderBy(desc(s.workspaces.createdAt));
    return json({
      products,
      stores: stores.map((w) => ({
        id: w.id, name: w.name, slug: w.slug, city: w.city || "", logoUrl: w.logoUrl || "", coverUrl: w.coverUrl || "", trialEndsAt: w.trialEndsAt,
      })),
    });
  }

  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً", 401);
  const b = await readBody(req);

  if (req.method === "POST") {
    const perms = await getPermissions(user);
    let storeId: string | null = null;
    if (b.storeId && hasPerm(perms, "products.manage", String(b.storeId))) storeId = String(b.storeId);
    else if (user.primaryWorkspaceId) storeId = user.primaryWorkspaceId;
    else if (perms.memberships[0]) storeId = perms.memberships[0].workspaceId;
    if (!storeId) return fail("لا يوجد متجر مرتبط بحسابك بعد. اطلب فتح متجر من صفحة البيع وسيعتمده مدير النظام", 403);
    if (!hasPerm(perms, "products.manage", storeId)) {
      return fail("ليس لديك صلاحية إدارة المنتجات في هذا المتجر", 403);
    }
    const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, storeId)).limit(1);
    if (!ws) return fail("المتجر غير موجود", 404);
    if (ws.status !== "active" && !hasPerm(perms, "platform.merchants.approve")) return fail("المتجر بانتظار اعتماد إدارة المنصة قبل نشر المنتجات", 403);
    if (!String(b.title || "").trim()) return fail("أدخل اسم المنتج");
    const price = parseInt(b.price);
    if (!price || price <= 0) return fail("أدخل سعراً صحيحاً بالريال اليمني");

    const main = String(b.category || "clothes");
    const catSlug = String(b.categorySlug || defaultSlugForMain(main));
    const productType = resolveProductType(b.productType, catSlug, main);
    if (b.productType && !productType) return fail("نوع المنتج غير مدعوم. اختر نوعاً من التصنيفات المتاحة.");
    let [cat] = await db.select().from(s.categories).where(eq(s.categories.slug, catSlug)).limit(1);
    if (!cat) {
      const categoryName = String(b.categoryName || main).slice(0, 60);
      [cat] = await db.insert(s.categories).values({
        slug: catSlug,
        name: categoryName,
        nameAr: categoryName,
        isActive: true,
      }).returning();
    }

    const rawVariants = Array.isArray(b.variants) ? b.variants : [];
    if (rawVariants.length > 100) return fail("لا يمكن إضافة أكثر من 100 تركيبة للمنتج الواحد.");
    const normalizedVariants: any[] = [];
    const variantKeys = new Set<string>();
    for (let index = 0; index < rawVariants.length; index++) {
      const input = rawVariants[index] || {};
      const sizeLabel = String(input.sizeLabel ?? "").trim();
      const colorLabel = String(input.colorLabel ?? "").trim();
      const stockQuantity = Number(input.stockQuantity);
      const colorHex = String(input.colorHex ?? "").trim();
      const sku = String(input.sku ?? "").trim();
      const barcode = String(input.barcode ?? "").trim();
      const imageUrl = String(input.imageUrl ?? "").trim();
      if ((!sizeLabel && !colorLabel) || sizeLabel.length > 40 || colorLabel.length > 40) {
        return fail(`بيانات المقاس أو اللون غير صحيحة في التركيبة رقم ${index + 1}.`);
      }
      if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0 || stockQuantity > 2147483647) {
        return fail(`كمية المخزون غير صحيحة في التركيبة رقم ${index + 1}.`);
      }
      if (colorHex && !/^#[0-9A-Fa-f]{6}$/.test(colorHex)) {
        return fail(`رمز اللون غير صحيح في التركيبة رقم ${index + 1}.`);
      }
      if (sku.length > 120 || barcode.length > 128 || imageUrl.length > 2048) {
        return fail(`بيانات SKU أو الباركود أو الصورة طويلة أكثر من المسموح في التركيبة رقم ${index + 1}.`);
      }
      const combinationKey = `${sizeLabel.toLocaleLowerCase()}\u0000${colorLabel.toLocaleLowerCase()}`;
      if (variantKeys.has(combinationKey)) return fail("توجد تركيبات مكررة للمقاس واللون.");
      variantKeys.add(combinationKey);
      normalizedVariants.push({
        sizeLabel: sizeLabel || null,
        colorLabel: colorLabel || null,
        stockQuantity,
        isActive: true,
        colorHex: colorHex || null,
        sku: sku || null,
        barcode: barcode || null,
        imageUrl: imageUrl || null,
      });
    }

    const variantStockTotal = normalizedVariants.reduce((sum, variant) => sum + variant.stockQuantity, 0);
    if (!Number.isSafeInteger(variantStockTotal) || variantStockTotal > 2147483647) {
      return fail("إجمالي مخزون متغيرات المنتج يتجاوز الحد المسموح.");
    }
    const variantSizes = [...new Set(normalizedVariants.map((v) => v.sizeLabel).filter(Boolean))];
    const variantColors = [...new Set(normalizedVariants.map((v) => v.colorLabel).filter(Boolean))];
    const totalStock = normalizedVariants.length ? variantStockTotal : Math.max(0, parseInt(b.stock) || 0);
    const sizesText = normalizedVariants.length ? variantSizes.join(", ") : String(b.sizes || "");
    const colorsText = normalizedVariants.length ? variantColors.join(", ") : String(b.colors || "أسود,أبيض");

    let uploadedProductImages: Array<{ path: string; url: string }> = [];
    try {
      uploadedProductImages = await uploadProductImages(storeId, user.id, b.imageDataUrls);
    } catch (error) {
      return fail((error as Error)?.message || "تعذر رفع صور المنتج.", 400);
    }
    const productImageUrls = uploadedProductImages.map((item) => item.url);
    if (!productImageUrls.length && String(b.imageUrl || "").trim()) {
      productImageUrls.push(String(b.imageUrl).trim().slice(0, 2048));
    }

    const productId = randomUUID();
    let created: any;
    try {
      created = await db.transaction(async (tx) => {
      const [row] = await tx.insert(s.products).values({
        id: productId,
        slug: "anqah-" + randomUUID().slice(0, 8),
        nameAr: String(b.title).trim(),
        descriptionAr: String(b.description || ""),
        categoryId: cat.id,
        storeId,
        brand: String(b.brand || ws.name),
        productType,
        priceYer: price,
        compareAtPriceYer: b.oldPrice ? parseInt(b.oldPrice) : null,
        images: productImageUrls.length ? productImageUrls : ["https://images.pexels.com/photos/13343424/pexels-photo-13343424.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
        stockQuantity: totalStock,
        averageRating: 0,
        reviewCount: 0,
        salesCount: 0,
        colors: colorsText,
        sizes: sizesText,
        isFeatured: !!b.isFeatured,
        isPublished: true,
      }).returning();
      if (normalizedVariants.length) {
        await tx.insert(s.productVariants).values(normalizedVariants.map((variant) => ({
          ...variant,
          productId: row.id,
        })));
      }
      return row;
      });
    } catch (error) {
      if (uploadedProductImages.length) {
        await deleteProductMediaPaths(uploadedProductImages.map((item) => item.path));
      }
      throw error;
    }

    await audit(user.id, "product.created", "product", created.id, {
      title: created.nameAr,
      storeId,
      variantCount: normalizedVariants.length,
      initialStock: totalStock,
    }, storeId);
    const [mapped] = await enrichProducts([created]);
    return json({ product: mapped, uploadedImageCount: uploadedProductImages.length });
  }

  if (req.method === "PATCH") {
    if (b.action === "adjustVariantStock") {
      const productId = String(b.id || "");
      if (!productId) return fail("معرّف المنتج مطلوب", 400);

      const [product] = await db.select().from(s.products)
        .where(eq(s.products.id, productId))
        .limit(1);
      if (!product) return fail("المنتج غير موجود", 404);

      const permissions = await getPermissions(user);
      if (!hasPerm(permissions, "inventory.manage", product.storeId)) {
        return fail("تتطلب تسوية المخزون صلاحية inventory.manage لهذا المتجر", 403);
      }

      const delta = Number(b.delta);
      if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 10000) {
        return fail("أدخل كمية تعديل صحيحة بين 1 و10,000، مع اختيار زيادة أو نقص.", 400);
      }

      const variantId = b.variantId ? String(b.variantId) : null;
      if (variantId) {
        const [variant] = await db.select({ id: s.productVariants.id })
          .from(s.productVariants)
          .where(and(
            eq(s.productVariants.id, variantId),
            eq(s.productVariants.productId, productId),
            eq(s.productVariants.isActive, true),
          ))
          .limit(1);
        if (!variant) return fail("المتغير غير موجود أو غير نشط لهذا المنتج", 404);
      } else {
        const [activeVariant] = await db.select({ id: s.productVariants.id })
          .from(s.productVariants)
          .where(and(
            eq(s.productVariants.productId, productId),
            eq(s.productVariants.isActive, true),
          ))
          .limit(1);
        if (activeVariant) return fail("حدد المقاس واللون المراد تعديل مخزونهما.", 400);
      }

      const note = String(b.note || "تعديل من مساحة المتجر").trim().slice(0, 500);
      try {
        const newStock = await db.transaction(async (tx) => {
          await tx.execute(sql`
            select set_config('request.jwt.claim.sub', ${user.id}::text, true)
          `);
          const result: any = await tx.execute(sql`
            select public.adjust_workspace_inventory(
              ${productId}::uuid,
              ${variantId}::uuid,
              ${delta}::integer,
              ${note}::text
            ) as stock_quantity
          `);
          const rows = result?.rows ?? result;
          return Number(rows?.[0]?.stock_quantity);
        });

        if (!Number.isSafeInteger(newStock) || newStock < 0) {
          return fail("لم يُرجع الخادم رصيداً جديداً صالحاً للمخزون", 500);
        }

        return json({
          ok: true,
          productId,
          variantId,
          delta,
          stockQuantity: newStock,
        });
      } catch (error) {
        const message = String((error as Error)?.message || error || "");
        if (/inventory management permission required|42501/i.test(message)) {
          return fail("لا تملك صلاحية إدارة مخزون هذا المتجر", 403);
        }
        if (/cannot become negative|cannot be negative/i.test(message)) {
          return fail("لا يمكن أن يصبح المخزون أقل من صفر.", 409);
        }
        if (/variant unavailable|branch inventory row missing/i.test(message)) {
          return fail("تعذر تسوية هذا المتغير؛ تحقق من ارتباط مخزونه بفرع المتجر.", 409);
        }
        console.error("inventory adjustment failed", message);
        return fail("تعذر تحديث المخزون. لم يتم اعتماد أي تعديل.", 409);
      }
    }

    if (!b.id) return fail("Missing id");
    const [existing] = await db.select().from(s.products).where(eq(s.products.id, b.id)).limit(1);
    if (!existing) return fail("المنتج غير موجود", 404);
    const perms = await getPermissions(user);
    // Inventory managers use the dedicated stock-adjustment endpoint. Editing
    // price, description, images or publication state requires products.manage.
    const canManage = hasPerm(perms, "products.manage", existing.storeId);
    if (!canManage) return fail("تعديل بيانات المنتج يتطلب صلاحية products.manage؛ استخدم تسوية المخزون لتعديل الكميات", 403);

    const patch: any = { updatedAt: new Date() };
    if (b.title !== undefined) patch.nameAr = String(b.title).trim();
    if (b.description !== undefined) patch.descriptionAr = String(b.description);
    if (b.price !== undefined) patch.priceYer = parseInt(b.price);
    if ("oldPrice" in b) patch.compareAtPriceYer = b.oldPrice ? parseInt(b.oldPrice) : null;
    if (b.stock !== undefined) patch.stockQuantity = Math.max(0, parseInt(b.stock) || 0);
    if (b.imageUrl) patch.images = [String(b.imageUrl)];
    if (b.colors !== undefined) patch.colors = String(b.colors);
    if (b.sizes !== undefined) patch.sizes = String(b.sizes);
    if (b.brand !== undefined) patch.brand = String(b.brand);
    if (b.isFeatured !== undefined) patch.isFeatured = !!b.isFeatured;
    if (b.isPublished !== undefined) patch.isPublished = !!b.isPublished;
    const [currentCategory] = await db.select().from(s.categories).where(eq(s.categories.id, existing.categoryId)).limit(1);
    let targetCategorySlug = currentCategory?.slug || "";
    const categoryWasChanged = b.category !== undefined || b.categorySlug !== undefined;
    if (categoryWasChanged) {
      const requestedMain = String(b.category || "");
      const requestedSlug = String(b.categorySlug || (requestedMain ? defaultSlugForMain(requestedMain) : targetCategorySlug));
      const [cat] = await db.select().from(s.categories).where(eq(s.categories.slug, requestedSlug)).limit(1);
      if (!cat) return fail("التصنيف المحدد غير موجود", 404);
      patch.categoryId = cat.id;
      targetCategorySlug = cat.slug;
    }
    if (b.productType !== undefined || categoryWasChanged) {
      const inferredType = resolveProductType(b.productType, targetCategorySlug, String(b.category || ""));
      if (b.productType && !inferredType) return fail("نوع المنتج غير مدعوم. اختر نوعاً من التصنيفات المتاحة.");
      patch.productType = inferredType;
    }
    const [row] = await db.update(s.products).set(patch).where(eq(s.products.id, b.id)).returning();
    await audit(user.id, "product.updated", "product", row.id, { patch }, existing.storeId);
    const [mapped] = await enrichProducts([row]);
    return json({ product: mapped });
  }

  if (req.method === "DELETE") {
    const [existing] = await db.select().from(s.products).where(eq(s.products.id, b.id)).limit(1);
    if (!existing) return fail("المنتج غير موجود", 404);
    const perms = await getPermissions(user);
    if (!hasPerm(perms, "products.manage", existing.storeId)) return fail("ليس لديك صلاحية حذف هذا المنتج", 403);
    await db.delete(s.products).where(eq(s.products.id, b.id));
    await audit(user.id, "product.deleted", "product", b.id, { title: existing.nameAr }, existing.storeId);
    return json({ ok: true });
  }

  return fail("الطريقة غير مدعومة", 405);
}

/* ======================= cart ======================= */
async function loadCart(userId: string) {
  const items = await db.select().from(s.cartItems).where(eq(s.cartItems.userId, userId));
  const enriched: any[] = [];
  if (items.length) {
    const pids = [...new Set(items.map((i) => i.productId))];
    const prods = await db.select().from(s.products).where(inArray(s.products.id, pids));
    const catIds = [...new Set(prods.map((p) => p.categoryId))];
    const storeIds = [...new Set(prods.map((p) => p.storeId))];
    const cats = catIds.length ? await db.select().from(s.categories).where(inArray(s.categories.id, catIds)) : [];
    const stores = storeIds.length ? await db.select().from(s.workspaces).where(inArray(s.workspaces.id, storeIds)) : [];
    const sMap = new Map(stores.map((x) => [x.id, x]));
    const cMap = new Map(cats.map((x) => [x.id, x]));
    const pMap = new Map(prods.map((p) => [p.id, p]));
    const { mapProduct } = await import("./core.ts");
    for (const it of items) {
      const p = pMap.get(it.productId);
      if (!p) continue;
      enriched.push({
        id: it.id, quantity: it.quantity, variantId: it.variantId || null,
        size: it.sizeLabel || "", color: it.colorLabel || "",
        product: mapProduct(p, sMap.get(p.storeId), cMap.get(p.categoryId)?.slug),
      });
    }
  }
  const favs = await db.select({ productId: s.favorites.productId }).from(s.favorites).where(eq(s.favorites.userId, userId));
  return { cart: enriched, favoriteIds: favs.map((f) => f.productId) };
}

export async function cartRoute(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (req.method === "GET") {
    if (!user) return json({ cart: [], favoriteIds: [] });
    return json(await loadCart(user.id));
  }
  if (!user) return fail("سجّل الدخول أولاً", 401);
  const b = await readBody(req);

  if (req.method === "POST") {
    if (!b.productId) return fail("Missing productId");
    const qty = Math.max(1, Math.min(99, parseInt(b.quantity) || 1));
    let size = String(b.size || "");
    let color = String(b.color || "");
    const [product] = await db.select({
      id: s.products.id,
      storeId: s.products.storeId,
    })
      .from(s.products)
      .where(and(eq(s.products.id, String(b.productId)), eq(s.products.isPublished, true)))
      .limit(1);
    if (!product) return fail("المنتج غير متاح للشراء", 404);

    const [activeStore] = await db.select({ id: s.workspaces.id })
      .from(s.workspaces)
      .where(and(
        eq(s.workspaces.id, product.storeId),
        eq(s.workspaces.workspaceType, "store"),
        eq(s.workspaces.status, "active"),
      ))
      .limit(1);
    if (!activeStore) return fail("المتجر غير نشط حالياً ولا يمكن إضافة منتجاته إلى السلة", 404);

    const variants = await db.select().from(s.productVariants)
      .where(and(eq(s.productVariants.productId, product.id), eq(s.productVariants.isActive, true)));
    let variantId: string | null = null;
    if (variants.length) {
      const requestedVariantId = String(b.variantId || "");
      const variant = requestedVariantId
        ? variants.find((item) => item.id === requestedVariantId)
        : variants.find((item) =>
            String(item.sizeLabel || "") === size &&
            String(item.colorLabel || "") === color
          );
      if (!variant) return fail("اختر مقاساً ولوناً متاحين لهذا المنتج قبل إضافته إلى السلة");
      if (Number(variant.stockQuantity) < qty) return fail("الكمية المطلوبة غير متوفرة لهذا المقاس واللون", 409);
      variantId = variant.id;
      size = variant.sizeLabel || size;
      color = variant.colorLabel || color;
    } else if (b.variantId) {
      return fail("الخيار المحدد لا ينتمي إلى هذا المنتج", 400);
    }

    const conditions = [
      eq(s.cartItems.userId, user.id),
      eq(s.cartItems.productId, product.id),
      eq(s.cartItems.sizeLabel, size),
      eq(s.cartItems.colorLabel, color),
    ];
    conditions.push(variantId ? eq(s.cartItems.variantId, variantId) : isNull(s.cartItems.variantId));
    const [existing] = await db.select().from(s.cartItems).where(and(...conditions)).limit(1);
    if (existing) {
      await db.update(s.cartItems)
        .set({ quantity: existing.quantity + qty, updatedAt: new Date() })
        .where(eq(s.cartItems.id, existing.id));
    } else {
      await db.insert(s.cartItems).values({
        userId: user.id, productId: product.id, variantId,
        quantity: qty, sizeLabel: size, colorLabel: color,
      });
    }
    return json(await loadCart(user.id));
  }

  if (req.method === "PATCH") {
    const qty = parseInt(b.quantity);
    if (!b.id || isNaN(qty)) return fail("بيانات غير صحيحة");
    if (qty <= 0) await db.delete(s.cartItems).where(and(eq(s.cartItems.id, b.id), eq(s.cartItems.userId, user.id)));
    else await db.update(s.cartItems).set({ quantity: qty, updatedAt: new Date() }).where(and(eq(s.cartItems.id, b.id), eq(s.cartItems.userId, user.id)));
    return json(await loadCart(user.id));
  }

  if (req.method === "DELETE") {
    if (b.id) await db.delete(s.cartItems).where(and(eq(s.cartItems.id, b.id), eq(s.cartItems.userId, user.id)));
    else if (b.clear) await db.delete(s.cartItems).where(eq(s.cartItems.userId, user.id));
    return json(await loadCart(user.id));
  }

  return fail("الطريقة غير مدعومة", 405);
}

/* ======================= favorites ======================= */
export async function favoritesRoute(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (req.method === "GET") {
    if (!user) return json({ favoriteIds: [] });
    const rows = await db.select({ productId: s.favorites.productId }).from(s.favorites).where(eq(s.favorites.userId, user.id));
    return json({ favoriteIds: rows.map((r) => r.productId) });
  }
  if (req.method === "POST") {
    if (!user) return fail("سجّل الدخول أولاً لحفظ المفضلة", 401);
    const b = await readBody(req);
    const [existing] = await db.select().from(s.favorites).where(and(eq(s.favorites.userId, user.id), eq(s.favorites.productId, b.productId))).limit(1);
    if (existing) await db.delete(s.favorites).where(and(eq(s.favorites.userId, user.id), eq(s.favorites.productId, b.productId)));
    else await db.insert(s.favorites).values({ userId: user.id, productId: b.productId });
    const rows = await db.select({ productId: s.favorites.productId }).from(s.favorites).where(eq(s.favorites.userId, user.id));
    return json({ favoriteIds: rows.map((r) => r.productId) });
  }
  return fail("الطريقة غير مدعومة", 405);
}

/* ======================= reviews ======================= */
export async function reviewsRoute(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً لإضافة تقييم", 401);
  const b = await readBody(req);


  if (req.method === "POST" && b.action === "report") {
    const reviewId = String(b.reviewId || "").trim();
    const reason = String(b.reason || "");
    const details = String(b.details || "").trim();
    const allowedReasons = ["spam", "offensive", "irrelevant", "fake", "other"];
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reviewId)) return fail("معرّف التقييم غير صحيح", 400);
    if (!allowedReasons.includes(reason)) return fail("اختر سبباً صحيحاً للإبلاغ", 400);
    if (details.length > 500) return fail("تفاصيل البلاغ تتجاوز 500 حرف", 400);
    try {
      const result = await db.transaction(async (tx) => {
        const [review] = await tx.select().from(s.reviews)
          .where(eq(s.reviews.id, reviewId)).for("update").limit(1);
        if (!review || !review.isPublished) return { ok: false as const, message: "هذا التقييم غير متاح للإبلاغ", status: 404 };
        if (review.userId === user.id) return { ok: false as const, message: "لا يمكنك الإبلاغ عن تقييمك الخاص", status: 403 };
        const [existing] = await tx.select({ id: s.reviewReports.id }).from(s.reviewReports)
          .where(and(eq(s.reviewReports.reviewId, reviewId), eq(s.reviewReports.reporterId, user.id))).limit(1);
        if (existing) return { ok: false as const, message: "سبق أن أبلغت عن هذا التقييم", status: 409 };
        await tx.insert(s.reviewReports).values({ reviewId, reporterId: user.id, reason, details: details || null });
        const counts = await tx.select({ total: sql<number>`count(*)::int` }).from(s.reviewReports)
          .where(and(eq(s.reviewReports.reviewId, reviewId), eq(s.reviewReports.status, "open")));
        const openCount = Number(counts[0]?.total || 0);
        const hidden = openCount >= 3 && review.isPublished;
        if (hidden) await tx.update(s.reviews).set({ isPublished: false })
          .where(and(eq(s.reviews.id, reviewId), eq(s.reviews.isPublished, true)));
        return { ok: true as const, openCount, hidden, authorId: review.userId, productId: review.productId };
      });
      if (!result.ok) return fail(result.message, result.status);
      if (result.hidden && result.authorId) {
        await notify(result.authorId, "review_reported_hidden", "تم إخفاء تقييمك مؤقتاً",
          "وصل تقييمك إلى ثلاثة بلاغات مفتوحة من عملاء مختلفين، وأصبح مخفياً مؤقتاً حتى تراجعه الإدارة.",
          "product", result.productId);
      }
      await audit(user.id, "review.reported", "review", reviewId, {
        reason, openReports: result.openCount, autoHidden: result.hidden,
      });
      return json({
        reported: true, hidden: result.hidden, openReports: result.openCount,
        message: result.hidden
          ? "تم تسجيل البلاغ وإخفاء التقييم مؤقتاً لحين مراجعة الإدارة."
          : "تم إرسال البلاغ إلى الإدارة. شكراً لمساعدتنا في تحسين المجتمع.",
      });
    } catch (error) {
      const message = String((error as Error)?.message || error || "");
      if (/23505|duplicate key/i.test(message)) return fail("سبق أن أبلغت عن هذا التقييم", 409);
      console.error("review report failed", message);
      return fail("تعذر إرسال البلاغ حالياً", 500);
    }
  }

  if (req.method === "POST") {
    const productId = String(b.productId || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) {
      return fail("معرّف المنتج غير صحيح", 400);
    }
    const rating = Number.parseInt(String(b.rating ?? "5"), 10);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return fail("التقييم يجب أن يكون من نجمة إلى خمس نجوم", 400);
    }
    const reviewText = String(b.comment || "").trim();
    if (!reviewText) return fail("اكتب تعليقك أولاً");
    if (reviewText.length > 2000) return fail("التعليق أطول من الحد المسموح (2000 حرف)", 400);

    const requestedOrderId = String(b.orderId || "").trim();
    if (requestedOrderId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i.test(requestedOrderId)) {
      return fail("معرّف الطلب غير صحيح", 400);
    }

    // The review must come from this customer's delivered order line.
    const purchaseFilters: any[] = [
      eq(s.orders.userId, user.id),
      eq(s.orders.status, "delivered"),
      eq(s.orderItems.productId, productId),
    ];
    if (requestedOrderId) purchaseFilters.push(eq(s.orders.id, requestedOrderId));
    const [purchase] = await db.select({ orderId: s.orders.id })
      .from(s.orders)
      .innerJoin(s.orderItems, eq(s.orderItems.orderId, s.orders.id))
      .where(and(...purchaseFilters))
      .orderBy(desc(s.orders.createdAt))
      .limit(1);
    if (!purchase) return fail("يمكنك تقييم المنتج بعد توصيل طلب يحتوي عليه فقط", 403);

    const reviewId = randomUUID();
    let imagePaths: string[] = [];
    try {
      imagePaths = await uploadReviewImages(user.id, reviewId, b.images);
      const [row] = await db.insert(s.reviews).values({
        id: reviewId,
        productId,
        orderId: purchase.orderId,
        userId: user.id,
        rating,
        reviewText,
        images: imagePaths,
        isPublished: false,
      }).returning();
      await audit(user.id, "review.submitted", "review", row.id, {
        productId, rating, imageCount: imagePaths.length,
      });
      return json({
        review: {
          id: row.id,
          orderId: row.orderId,
          userName: user.displayName || "عميلة",
          rating: row.rating,
          comment: row.reviewText,
          images: [],
          isPublished: false,
          createdAt: row.createdAt,
        },
        message: "تم استلام تقييمك" + (imagePaths.length ? ` مع ${imagePaths.length} صور` : "") + "، وسيظهر بعد مراجعته واعتماده.",
      });
    } catch (error) {
      if (imagePaths.length) await deleteReviewImagePaths(imagePaths);
      const message = String((error as Error)?.message || error || "");
      if (/23505|duplicate key/i.test(message)) {
        return fail("سبق أن أرسلت تقييماً لهذا المنتج ضمن هذا الطلب", 409);
      }
      console.error("review submission failed", message);
      return fail(message.startsWith("استخدم") || message.startsWith("يمكن") || message.startsWith("يجب") ||
        message.startsWith("إجمالي") || message.startsWith("حجم") || message.startsWith("محتوى") ||
        message.startsWith("إعدادات") || message.startsWith("معرّف")
        ? message : "تعذر إرسال التقييم حالياً", 400);
    }
  }

  if (req.method === "DELETE") {
    const reviewId = String(b.id || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reviewId)) {
      return fail("معرّف التقييم غير صحيح", 400);
    }
    const [review] = await db.select().from(s.reviews)
      .where(eq(s.reviews.id, reviewId))
      .limit(1);
    if (!review) return fail("التقييم غير موجود", 404);

    if (review.userId !== user.id) {
      const [product] = await db.select({ storeId: s.products.storeId })
        .from(s.products)
        .where(eq(s.products.id, review.productId))
        .limit(1);
      const perms = await getPermissions(user);
      const canModerate = hasPerm(perms, "products.moderate");
      const canManageStore = !!product && hasPerm(perms, "products.manage", product.storeId);
      if (!canModerate && !canManageStore) {
        return fail("يمكنك حذف تقييمك فقط، أو يلزمك إذن إدارة تقييمات هذا المتجر", 403);
      }
    }

    await db.delete(s.reviews).where(eq(s.reviews.id, reviewId));
    await deleteReviewImagePaths(review.images);
    return json({ ok: true });
  }

  return fail("الطريقة غير مدعومة", 405);
}

/* ======================= notifications ======================= */
export async function notificationsRoute(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (req.method === "GET") {
    if (!user) return json({ notifications: [], unread: 0 });
    const rows = await db.select().from(s.notifications).where(eq(s.notifications.userId, user.id)).orderBy(desc(s.notifications.createdAt)).limit(50);
    return json({ notifications: rows, unread: rows.filter((r) => !r.isRead).length });
  }
  if (req.method === "PATCH") {
    if (!user) return fail("غير مصرّح", 401);
    const b = await readBody(req);
    if (b.id) await db.update(s.notifications).set({ isRead: true }).where(and(eq(s.notifications.id, b.id), eq(s.notifications.userId, user.id)));
    else await db.update(s.notifications).set({ isRead: true }).where(eq(s.notifications.userId, user.id));
    return json({ ok: true });
  }
  return fail("الطريقة غير مدعومة", 405);
}


/* ======================= customer address book ======================= */
function addressInput(body: any) {
  const recipientName = String(body.recipientName || "").trim();
  const phone = String(body.phone || "").trim();
  const city = String(body.city || "").trim();
  const district = String(body.district || "").trim();
  const addressLine = String(body.addressLine || "").trim();
  const landmark = String(body.landmark || "").trim();
  if (recipientName.length < 2 || recipientName.length > 100) throw new Error("أدخل اسم المستلم بطول يتراوح بين حرفين و100 حرف.");
  if (!/^[0-9+() -]{7,25}$/.test(phone)) throw new Error("أدخل رقم هاتف صحيحاً يتضمن مفتاح الدولة.");
  if (city.length < 2 || city.length > 80) throw new Error("أدخل المدينة بشكل صحيح.");
  if (district.length > 100) throw new Error("اسم الحي أطول من المسموح.");
  if (addressLine.length < 3 || addressLine.length > 300) throw new Error("أدخل العنوان بالتفصيل.");
  if (landmark.length > 200) throw new Error("العلامة المميزة أطول من المسموح.");
  return { recipientName, phone, city, district, addressLine, landmark };
}

function publicAddress(row: any) {
  return {
    id: row.id,
    recipientName: row.recipientName,
    phone: row.phone,
    city: row.city,
    district: row.district || "",
    addressLine: row.addressLine,
    landmark: row.landmark || "",
    isDefault: !!row.isDefault,
    createdAt: row.createdAt,
  };
}

export async function addressesRoute(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول لإدارة عناوين التوصيل", 401);

  if (req.method === "GET") {
    const rows = await db.select().from(s.addresses)
      .where(eq(s.addresses.userId, user.id))
      .orderBy(desc(s.addresses.isDefault), desc(s.addresses.createdAt));
    return json({ addresses: rows.map(publicAddress) });
  }

  if (req.method === "POST") {
    const body = await readBody(req);
    let values: ReturnType<typeof addressInput>;
    try { values = addressInput(body); }
    catch (error) { return fail((error as Error).message, 400); }

    const created = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}::text)::bigint)`);
      const existing = await tx.select().from(s.addresses)
        .where(eq(s.addresses.userId, user.id))
        .orderBy(desc(s.addresses.createdAt));
      // Keep exactly one default. If older rows have none, the first new
      // address becomes the default even when the checkbox was not selected.
      const makeDefault = body.isDefault === true || !existing.some((row) => row.isDefault);
      if (makeDefault) {
        await tx.update(s.addresses).set({ isDefault: false })
          .where(eq(s.addresses.userId, user.id));
      }
      const [row] = await tx.insert(s.addresses).values({
        userId: user.id,
        ...values,
        isDefault: makeDefault,
      }).returning();
      return row;
    });
    await audit(user.id, "address.created", "address", created.id, { isDefault: created.isDefault });
    return json({ address: publicAddress(created) });
  }

  if (req.method === "PATCH") {
    const body = await readBody(req);
    const id = String(body.id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return fail("معرّف العنوان غير صحيح", 400);
    }

    let values: ReturnType<typeof addressInput> | null = null;
    if (body.action !== "setDefault") {
      try { values = addressInput(body); }
      catch (error) { return fail((error as Error).message, 400); }
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}::text)::bigint)`);
      const rows = await tx.select().from(s.addresses)
        .where(eq(s.addresses.userId, user.id))
        .orderBy(desc(s.addresses.createdAt));
      const existing = rows.find((row) => row.id === id);
      if (!existing) return { found: false, row: null };

      if (body.action === "setDefault") {
        await tx.update(s.addresses).set({ isDefault: false })
          .where(eq(s.addresses.userId, user.id));
        const [updated] = await tx.update(s.addresses).set({ isDefault: true })
          .where(and(eq(s.addresses.id, id), eq(s.addresses.userId, user.id)))
          .returning();
        return { found: true, row: updated };
      }

      // Enforce one default address even when repairing an older account
      // whose saved addresses were created before the default flow existed.
      const otherDefault = rows.find((row) => row.id !== id && row.isDefault);
      const newestOther = rows.find((row) => row.id !== id);
      let defaultId: string;
      if (body.isDefault === true) {
        defaultId = id;
      } else if (existing.isDefault) {
        // Do not leave an account without a default when its current default
        // is unchecked; promote the newest remaining address, or retain it
        // when it is the user's only address.
        defaultId = newestOther?.id || id;
      } else {
        defaultId = otherDefault?.id || newestOther?.id || id;
      }

      await tx.update(s.addresses).set({ isDefault: false })
        .where(eq(s.addresses.userId, user.id));
      const [updated] = await tx.update(s.addresses)
        .set({ ...values!, isDefault: defaultId === id })
        .where(and(eq(s.addresses.id, id), eq(s.addresses.userId, user.id)))
        .returning();
      if (defaultId !== id) {
        await tx.update(s.addresses).set({ isDefault: true })
          .where(and(eq(s.addresses.id, defaultId), eq(s.addresses.userId, user.id)));
      }
      return { found: true, row: updated };
    });

    if (!result.found || !result.row) return fail("العنوان غير موجود في حسابك", 404);
    await audit(user.id, body.action === "setDefault" ? "address.default_changed" : "address.updated",
      "address", id, { isDefault: result.row.isDefault });
    return json({ address: publicAddress(result.row) });
  }

  if (req.method === "DELETE") {
    const body = await readBody(req);
    const id = String(body.id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return fail("معرّف العنوان غير صحيح", 400);
    }

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}::text)::bigint)`);
      const rows = await tx.select().from(s.addresses)
        .where(eq(s.addresses.userId, user.id))
        .orderBy(desc(s.addresses.createdAt));
      const existing = rows.find((row) => row.id === id);
      if (!existing) return { deleted: false, promoted: null };

      const remaining = rows.filter((row) => row.id !== id);
      let defaultId = remaining.find((row) => row.isDefault)?.id || null;
      if (existing.isDefault || !defaultId) defaultId = remaining[0]?.id || null;

      await tx.delete(s.addresses)
        .where(and(eq(s.addresses.id, id), eq(s.addresses.userId, user.id)));
      await tx.update(s.addresses).set({ isDefault: false })
        .where(eq(s.addresses.userId, user.id));

      let promoted = null;
      if (defaultId) {
        const [updated] = await tx.update(s.addresses).set({ isDefault: true })
          .where(and(eq(s.addresses.id, defaultId), eq(s.addresses.userId, user.id)))
          .returning();
        promoted = updated ? publicAddress(updated) : null;
      }
      return { deleted: true, promoted };
    });

    if (!result.deleted) return fail("العنوان غير موجود في حسابك", 404);
    await audit(user.id, "address.deleted", "address", id, { promotedDefault: !!result.promoted });
    return json({ ok: true, promotedDefault: result.promoted });
  }

  return fail("الطريقة غير مدعومة", 405);
}

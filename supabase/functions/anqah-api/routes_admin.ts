// Admin & team workspace: users, approvals, merchants, staff permissions, commissions, settings, audit.
import { eq, and, desc, inArray, sql } from "npm:drizzle-orm@0.45.2";
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import * as s from "./schema.ts";
import {
  json, fail, readBody, currentUser, getPermissions, hasPerm, isDeveloper, isPlatform, audit, notify,
  trialInfo, settingsMap, setSetting, createProfile, hashPassword, updateSupabaseAuthPassword, STAFF_ROLES, PLATFORM_CODES,
  signReviewImagePaths, deleteReviewImagePaths,
} from "./core.ts";



async function getReviewModerationQueue(user: any, perms: any): Promise<Response> {
  if (!isDeveloper(user) && !hasPerm(perms, "products.moderate")) return fail("إدارة تقييمات المنتجات تتطلب صلاحية products.moderate.", 403);
  const [pendingRows, reportRows] = await Promise.all([
    db.select().from(s.reviews).where(eq(s.reviews.isPublished, false)).orderBy(desc(s.reviews.createdAt)).limit(200),
    db.select({
      id: s.reviewReports.id, reviewId: s.reviewReports.reviewId, reason: s.reviewReports.reason,
      details: s.reviewReports.details, createdAt: s.reviewReports.createdAt,
      reporterName: s.profiles.displayName,
    }).from(s.reviewReports)
      .innerJoin(s.profiles, eq(s.profiles.id, s.reviewReports.reporterId))
      .where(eq(s.reviewReports.status, "open"))
      .orderBy(desc(s.reviewReports.createdAt)).limit(600),
  ]);
  const reviewIds = [...new Set([...pendingRows.map(x => x.id), ...reportRows.map(x => x.reviewId)])];
  const reviews = reviewIds.length
    ? await db.select().from(s.reviews).where(inArray(s.reviews.id, reviewIds)).orderBy(desc(s.reviews.createdAt))
    : [];
  const userIds = [...new Set(reviews.map(x => x.userId).filter(Boolean))] as string[];
  const productIds = [...new Set(reviews.map(x => x.productId).filter(Boolean))] as string[];
  const [authors, products] = await Promise.all([
    userIds.length ? db.select({ id: s.profiles.id, displayName: s.profiles.displayName }).from(s.profiles).where(inArray(s.profiles.id, userIds)) : Promise.resolve([]),
    productIds.length ? db.select({ id: s.products.id, nameAr: s.products.nameAr, images: s.products.images }).from(s.products).where(inArray(s.products.id, productIds)) : Promise.resolve([]),
  ]);
  const authorById = new Map(authors.map(x => [x.id, x.displayName]));
  const productById = new Map(products.map(x => [x.id, x]));
  const reportsByReview = new Map<string, typeof reportRows>();
  for (const report of reportRows) {
    const list = reportsByReview.get(report.reviewId) || [];
    list.push(report);
    reportsByReview.set(report.reviewId, list);
  }

  const imagePathGroups = reviews.map(review => Array.isArray(review.images) ? review.images.slice(0, 3) : []);
  const signedImages = await signReviewImagePaths(imagePathGroups.flat());
  let imageOffset = 0;
  const items = reviews.map((review, index) => {
    const product = productById.get(review.productId);
    const reports = reportsByReview.get(review.id) || [];
    const count = imagePathGroups[index].length;
    const images = signedImages.slice(imageOffset, imageOffset + count).filter(Boolean);
    imageOffset += count;
    return {
      id: review.id, productId: review.productId, orderId: review.orderId,
      rating: Number(review.rating || 0), comment: review.reviewText || "",
      authorName: authorById.get(review.userId || "") || "عميل",
      productTitle: product?.nameAr || "منتج", imageUrl: product?.images?.[0] || "",
      images,
      createdAt: review.createdAt, isPublished: !!review.isPublished,
      reports: reports.map(report => ({
        id: report.id, reason: report.reason, details: report.details || "",
        reporterName: report.reporterName || "عميل", createdAt: report.createdAt,
      })),
    };
  });

  const decisions = ["review.approve", "review.reject", "review.hide", "review.restore", "review.dismiss"];
  let historyRows: any[] = [];
  try {
    historyRows = await db.select().from(s.auditLog)
      .where(and(eq(s.auditLog.targetType, "review"), inArray(s.auditLog.action, decisions)))
      .orderBy(desc(s.auditLog.createdAt), desc(s.auditLog.id))
      .limit(100);
  } catch (error) {
    console.error("review moderation history read failed", error);
  }
  const historyUserIds = [...new Set(historyRows.flatMap(row => [
    row.actorUserId,
    (row.details as any)?.reviewerId,
  ]).filter(Boolean))] as string[];
  const historyProductIds = [...new Set(historyRows.map(row => (row.details as any)?.productId).filter(Boolean))] as string[];
  const [historyProfiles, historyProducts] = await Promise.all([
    historyUserIds.length
      ? db.select({ id: s.profiles.id, displayName: s.profiles.displayName }).from(s.profiles).where(inArray(s.profiles.id, historyUserIds))
      : Promise.resolve([]),
    historyProductIds.length
      ? db.select({ id: s.products.id, nameAr: s.products.nameAr }).from(s.products).where(inArray(s.products.id, historyProductIds))
      : Promise.resolve([]),
  ]);
  const historyNameById = new Map(historyProfiles.map(row => [row.id, row.displayName]));
  const historyProductById = new Map(historyProducts.map(row => [row.id, row.nameAr]));
  const history = historyRows.map(row => {
    const details = (row.details || {}) as any;
    const decision = String(details.decision || row.action.replace("review.", ""));
    return {
      id: String(row.id),
      action: row.action,
      decision,
      reviewId: row.targetId,
      reviewerName: details.reviewerName || historyNameById.get(details.reviewerId) || "عميل",
      actorName: details.actorName || historyNameById.get(row.actorUserId || "") || "مشرف",
      productTitle: details.productTitle || historyProductById.get(details.productId) || "منتج",
      commentPreview: String(details.commentPreview || ""),
      rating: Number(details.rating || 0),
      imageCount: Number(details.imageCount || 0),
      createdAt: row.createdAt,
    };
  });

  return json({
    pendingCount: items.filter(x => !x.isPublished && x.reports.length === 0).length,
    reportedCount: items.filter(x => x.reports.length > 0).length,
    reviews: items,
    history,
  });
}

export async function adminRoute(req: Request): Promise<Response> {
  if (req.method === "GET") return adminGet(req);
  if (req.method === "POST") return adminPost(req);
  return fail("الطريقة غير مدعومة", 405);
}

async function upsertOverride(membershipId: string, code: string, allowed: boolean, grantedBy: string, client: any = db) {
  const [found] = await client.select().from(s.workspaceMemberPermissions)
    .where(and(eq(s.workspaceMemberPermissions.membershipId, membershipId), eq(s.workspaceMemberPermissions.permissionCode, code)))
    .limit(1);
  if (found) {
    await client.update(s.workspaceMemberPermissions).set({ allowed, grantedBy, updatedAt: new Date() })
      .where(and(eq(s.workspaceMemberPermissions.membershipId, membershipId), eq(s.workspaceMemberPermissions.permissionCode, code)));
  } else {
    await client.insert(s.workspaceMemberPermissions).values({ membershipId, permissionCode: code, allowed, grantedBy });
  }
}

async function isRegisteredDeveloperAccount(userId: string): Promise<boolean> {
  const result: any = await db.execute(sql`
    select exists(
      select 1 from private.developer_accounts d
       where d.user_id = ${userId}::uuid
    ) as is_developer
  `);
  const rows = result?.rows ?? result;
  return !!rows?.[0]?.is_developer;
}

/* ======================= GET ======================= */
async function adminGet(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً", 401);

  const perms = await getPermissions(user);
  if (new URL(req.url).searchParams.get("reviews") === "1") {
    return await getReviewModerationQueue(user, perms);
  }
  const dev = isDeveloper(user);
  const plat = isPlatform(user);
  const canManageUsers = dev || hasPerm(perms, "platform.users.manage");
  const canManagePlatformRoles = dev || hasPerm(perms, "platform.roles.manage");
  const canApproveMerchants = dev || hasPerm(perms, "platform.merchants.approve");
  const canViewAllOrders = dev || hasPerm(perms, "orders.view_all") || hasPerm(perms, "platform.orders.manage");
  const canViewAllCommissions = dev || hasPerm(perms, "platform.commissions.view");
  const canViewAllStores = dev || canManageUsers || canApproveMerchants ||
    hasPerm(perms, "stores.view_all") || canViewAllOrders || canViewAllCommissions ||
    hasPerm(perms, "platform.inventory.view") || hasPerm(perms, "platform.inventory.manage") ||
    hasPerm(perms, "platform.offers.view") || hasPerm(perms, "platform.offers.manage");
  const canViewStoreOwnerProfiles = dev || canManageUsers || canApproveMerchants ||
    hasPerm(perms, "stores.view_all");

  const requestedWorkspaceIds = [...new Set([
    ...(user.primaryWorkspaceId ? [user.primaryWorkspaceId] : []),
    ...perms.memberships.map((m: any) => m.workspaceId),
  ])] as string[];

  const hasStoreTeamAccess = requestedWorkspaceIds.some((id) => hasPerm(perms, "team.manage", id));
  const hasStoreAccess = user.role === "merchant" || STAFF_ROLES.includes(user.role) || requestedWorkspaceIds.length > 0;
  const canUseAdmin = dev || canManageUsers || canManagePlatformRoles || canApproveMerchants || canViewAllOrders ||
    canViewAllCommissions || hasPerm(perms, "platform.audit.view") ||
    hasPerm(perms, "platform.settings.manage") || hasPerm(perms, "platform.support.manage") ||
    hasPerm(perms, "products.moderate") || hasPerm(perms, "platform.inventory.view") ||
    hasPerm(perms, "platform.inventory.manage") || hasPerm(perms, "platform.offers.view") ||
    hasPerm(perms, "platform.offers.manage") || hasStoreTeamAccess || hasStoreAccess;
  if (!canUseAdmin) return fail("لا تملك منحة تسمح بفتح مساحة الإدارة.", 403);

  const allWs = canViewAllStores
    ? await db.select().from(s.workspaces).where(eq(s.workspaces.workspaceType, "store")).orderBy(desc(s.workspaces.createdAt))
    : requestedWorkspaceIds.length
      ? await db.select().from(s.workspaces).where(inArray(s.workspaces.id, requestedWorkspaceIds)).orderBy(desc(s.workspaces.createdAt))
      : [];
  const scopedWs = allWs;
  const scopedIds = scopedWs.map((w) => w.id);

  let memberRows: any[] = [];
  if (dev || canManageUsers) {
    memberRows = await db.select().from(s.workspaceMembers).orderBy(desc(s.workspaceMembers.createdAt));
  } else {
    const teamManagedIds = scopedIds.filter((id) => hasPerm(perms, "team.manage", id));
    if (teamManagedIds.length) {
      memberRows = await db.select().from(s.workspaceMembers)
        .where(inArray(s.workspaceMembers.workspaceId, teamManagedIds))
        .orderBy(desc(s.workspaceMembers.createdAt));
    }
  }

  const visibleUserIds = [...new Set([
    user.id,
    ...memberRows.map((m: any) => m.userId),
    ...(canViewStoreOwnerProfiles ? scopedWs.map((w) => w.ownerUserId) : []),
  ])];
  const allUsers = dev || canManageUsers || canManagePlatformRoles
    ? await db.select().from(s.profiles).orderBy(desc(s.profiles.createdAt))
    : visibleUserIds.length
      ? await db.select().from(s.profiles).where(inArray(s.profiles.id, visibleUserIds)).orderBy(desc(s.profiles.createdAt))
      : [];
  const developerRegistryResult: any = await db.execute(sql`
    select user_id::text as user_id from private.developer_accounts
  `);
  const developerRegistryRows = developerRegistryResult?.rows ?? developerRegistryResult;
  const developerIds = new Set<string>((developerRegistryRows || []).map((r: any) => String(r.user_id)));
  const visibleUsers = dev
    ? allUsers
    : allUsers.filter((u) => u.role !== "developer" && !developerIds.has(u.id));

  const enrichedUsers: any[] = [];
  for (const u of visibleUsers) {
    const [mem] = await db.select().from(s.workspaceMembers).where(eq(s.workspaceMembers.userId, u.id)).limit(1);
    const ws = u.primaryWorkspaceId ? allWs.find((w) => w.id === u.primaryWorkspaceId) : undefined;
    enrichedUsers.push({
      id: u.id, name: u.displayName || "",
      email: (dev || canManageUsers) ? (u.email || "") : "",
      phone: (dev || canManageUsers) ? (u.phone || "") : "",
      role: developerIds.has(u.id) ? "developer" : u.role,
      isDeveloper: developerIds.has(u.id),
      accountType: developerIds.has(u.id) ? "platform" : u.accountType,
      accountStatus: u.accountStatus, avatarColor: u.avatarColor,
      primaryWorkspaceId: u.primaryWorkspaceId || "", workspaceName: ws?.name || "", memberRole: mem?.memberRole || "",
      createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
    });
  }

  const enrichedWs: any[] = [];
  for (const w of scopedWs) {
    const owner = allUsers.find((u) => u.id === w.ownerUserId);
    const canViewStoreProducts = dev || hasPerm(perms, "products.view", w.id);
    const canViewStoreOrders = dev || hasPerm(perms, "orders.view", w.id);
    const prods = canViewStoreProducts
      ? await db.select({ id: s.products.id }).from(s.products).where(eq(s.products.storeId, w.id))
      : [];
    const wsOrders = canViewStoreOrders
      ? await db.select().from(s.orders).where(eq(s.orders.storeId, w.id))
      : [];
    const t = trialInfo(w);
    enrichedWs.push({
      id: w.id, name: w.name, slug: w.slug || "", status: w.status, city: w.city || "", logoUrl: w.logoUrl || "",
      ownerName: owner?.displayName || "", ownerEmail: owner?.email || "", ownerId: canViewStoreOwnerProfiles ? w.ownerUserId : null,
      trialStartedAt: w.trialStartedAt, trialEndsAt: w.trialEndsAt, inTrial: t.inTrial, trialDaysLeft: t.daysLeft,
      commissionPercent: Number(w.commissionPercent ?? 1), productsCount: prods.length, ordersCount: wsOrders.length,
      revenue: wsOrders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + Number(o.subtotalYer || 0), 0),
      createdAt: w.createdAt,
    });
  }

  let commissions: any[] = [];
  let commissionTotals = { due: 0, waivedCount: 0, gross: 0, count: 0 };
  const commissionWorkspaceIds = canViewAllCommissions
    ? null
    : scopedIds.filter((id) => hasPerm(perms, "reports.view", id));
  if (canViewAllCommissions || commissionWorkspaceIds?.length) {
    const feeResult: any = canViewAllCommissions
      ? await db.execute(sql`
          select f.id, f.order_id, f.workspace_id, f.sale_amount_yer,
                 f.commission_rate, f.fee_amount_yer, f.trial_exempt, f.status,
                 f.created_at, f.settlement_id,
                 coalesce(o.order_number,'') as order_number,
                 coalesce(w.name,'') as workspace_name
            from public.platform_fees f
            left join public.orders o on o.id=f.order_id
            left join public.workspaces w on w.id=f.workspace_id
           order by f.created_at desc
           limit 150
        `)
      : await db.execute(sql`
          select f.id, f.order_id, f.workspace_id, f.sale_amount_yer,
                 f.commission_rate, f.fee_amount_yer, f.trial_exempt, f.status,
                 f.created_at, f.settlement_id,
                 coalesce(o.order_number,'') as order_number,
                 coalesce(w.name,'') as workspace_name
            from public.platform_fees f
            left join public.orders o on o.id=f.order_id
            left join public.workspaces w on w.id=f.workspace_id
           where f.workspace_id = any(${commissionWorkspaceIds}::uuid[])
           order by f.created_at desc
           limit 100
        `);
    const feeRows = feeResult?.rows ?? feeResult;
    commissions = (feeRows || []).map((c: any) => ({
      id: c.id,
      orderId: c.order_id,
      workspaceId: c.workspace_id,
      grossAmountYer: Number(c.sale_amount_yer || 0),
      commissionPercent: Number(c.commission_rate || 0),
      commissionAmountYer: Number(c.fee_amount_yer || 0),
      duringTrial: !!c.trial_exempt,
      status: c.status,
      createdAt: c.created_at,
      settlementId: c.settlement_id,
      orderNumber: c.order_number || "",
      workspaceName: c.workspace_name || "",
    }));

    const totalsResult: any = canViewAllCommissions
      ? await db.execute(sql`
          select count(*)::int as fee_count,
                 count(*) filter(where trial_exempt)::int as waived_count,
                 coalesce(sum(sale_amount_yer),0)::bigint as gross_yer,
                 coalesce(sum(fee_amount_yer) filter(where status='accrued'),0)::bigint as due_yer
            from public.platform_fees
        `)
      : await db.execute(sql`
          select count(*)::int as fee_count,
                 count(*) filter(where trial_exempt)::int as waived_count,
                 coalesce(sum(sale_amount_yer),0)::bigint as gross_yer,
                 coalesce(sum(fee_amount_yer) filter(where status='accrued'),0)::bigint as due_yer
            from public.platform_fees
           where workspace_id = any(${commissionWorkspaceIds}::uuid[])
        `);
    const totalsRows = totalsResult?.rows ?? totalsResult;
    const totals = totalsRows?.[0] || {};
    commissionTotals = {
      due: Number(totals.due_yer || 0),
      waivedCount: Number(totals.waived_count || 0),
      gross: Number(totals.gross_yer || 0),
      count: Number(totals.fee_count || 0),
    };
  }

  const catalog = await db.select().from(s.permissionCatalog).where(eq(s.permissionCatalog.isActive, true)).orderBy(s.permissionCatalog.code);
  const rolePerms = await db.select().from(s.workspaceRolePermissions);
  const platformGrants = dev
    ? await db.select().from(s.platformPermissionGrants)
    : plat
      ? await db.select().from(s.platformPermissionGrants)
          .where(eq(s.platformPermissionGrants.userId, user.id))
      : [];
  const members = memberRows;
  const memberIds = members.map((m) => m.id);
  const memberOverrides = memberIds.length
    ? await db.select().from(s.workspaceMemberPermissions).where(inArray(s.workspaceMemberPermissions.membershipId, memberIds))
    : [];

  const rawRequests = (dev || canApproveMerchants || canManageUsers || scopedIds.length)
    ? await db.select().from(s.accountRequests).orderBy(desc(s.accountRequests.createdAt)).limit(200)
    : [];
  const requests = rawRequests.filter((r) => {
    if (r.requestedRole === "merchant") return canApproveMerchants;
    return !!r.workspaceId && (canManageUsers || hasPerm(perms, "team.manage", r.workspaceId));
  }).slice(0, 50);

  let auditRows: any[] = [];
  if (dev || hasPerm(perms, "platform.audit.view")) {
    try {
      const rows = await db.select().from(s.auditLog).orderBy(desc(s.auditLog.createdAt)).limit(60);
      auditRows = rows.map((r) => ({ ...r, actorName: allUsers.find((u) => u.id === r.actorUserId)?.displayName || "النظام" }));
    } catch (e) {
      console.error("audit read failed", e);
    }
  }

  const rawSettings = await settingsMap();
  const settings = dev || hasPerm(perms, "platform.settings.manage")
    ? rawSettings
    : {
        currencies: rawSettings.currencies,
        payment_methods: rawSettings.payment_methods,
        store_contact: rawSettings.store_contact,
        free_shipping_threshold_yer: rawSettings.free_shipping_threshold_yer,
        shipping_fee_yer: rawSettings.shipping_fee_yer,
      };

  let allOrders: any[] = [];
  if (canViewAllOrders) {
    allOrders = await db.select().from(s.orders).orderBy(desc(s.orders.createdAt)).limit(200);
  } else {
    const orderWorkspaceIds = scopedIds.filter((id) => hasPerm(perms, "orders.view", id));
    if (orderWorkspaceIds.length) {
      allOrders = await db.select().from(s.orders).where(inArray(s.orders.storeId, orderWorkspaceIds))
        .orderBy(desc(s.orders.createdAt)).limit(200);
    }
  }

  return json({
    me: { role: dev ? "developer" : user.role, isDeveloper: dev, isAdmin: plat && !dev, permissions: perms.all },
    users: enrichedUsers,
    workspaces: enrichedWs,
    commissions,
    commissionTotals,
    catalog,
    rolePerms,
    platformGrants,
    members,
    memberOverrides,
    requests,
    audit: auditRows,
    settings,
    stats: {
      users: allUsers.length,
      merchants: allUsers.filter((u) => u.role === "merchant").length,
      customers: allUsers.filter((u) => u.role === "customer").length,
      staff: allUsers.filter((u) => STAFF_ROLES.includes(u.role)).length,
      pendingMerchants: canApproveMerchants ? allWs.filter((w) => w.status === "pending").length : 0,
      orders: allOrders.length,
      revenue: allOrders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + Number(o.subtotalYer || 0), 0),
    },
  });
}

/* ======================= POST (actions) ======================= */
async function adminPost(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً", 401);
  const b = await readBody(req);
  const action = String(b.action || "");
  const perms = await getPermissions(user);
  const dev = isDeveloper(user);
  const plat = isPlatform(user);
  const canManageUsers = dev || hasPerm(perms, "platform.users.manage");
  const canManagePlatformRoles = dev || hasPerm(perms, "platform.roles.manage");
  const canApproveMerchants = dev || hasPerm(perms, "platform.merchants.approve");
  const canSettleCommissions = dev || hasPerm(perms, "platform.commissions.settle");
  const deny = (m: string) => fail(m, 403);

  try {

    if (action === "moderateReview") {
      if (!dev && !hasPerm(perms, "products.moderate")) return deny("إدارة تقييمات المنتجات تتطلب صلاحية products.moderate.");
      const reviewId = String(b.reviewId || "").trim();
      const decision = String(b.decision || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reviewId)) return fail("معرّف التقييم غير صحيح.", 400);
      if (!["approve", "reject", "hide", "restore", "dismiss"].includes(decision)) return fail("قرار المراجعة غير صحيح.", 400);

      const result = await db.transaction(async tx => {
        const [review] = await tx.select().from(s.reviews).where(eq(s.reviews.id, reviewId)).for("update").limit(1);
        if (!review) return { ok: false as const, message: "التقييم غير موجود.", status: 404 };
        const openReports = await tx.select({ id: s.reviewReports.id }).from(s.reviewReports)
          .where(and(eq(s.reviewReports.reviewId, reviewId), eq(s.reviewReports.status, "open")));
        let changed = false;
        if (decision === "approve") {
          if (review.isPublished || openReports.length) return { ok: false as const, message: "هذا التقييم ليس ضمن قائمة الاعتماد العادية؛ استخدم إجراءات البلاغات.", status: 409 };
          await tx.update(s.reviews).set({ isPublished: true }).where(and(eq(s.reviews.id, reviewId), eq(s.reviews.isPublished, false)));
          changed = true;
        } else if (decision === "reject") {
          if (review.isPublished) return { ok: false as const, message: "لا يمكن حذف تقييم منشور من إجراء الرفض؛ أخفه أولاً.", status: 409 };
          await tx.delete(s.reviews).where(eq(s.reviews.id, reviewId));
          changed = true;
        } else if (decision === "hide") {
          if (!review.isPublished) return { ok: false as const, message: "التقييم مخفي بالفعل.", status: 409 };
          await tx.update(s.reviews).set({ isPublished: false }).where(eq(s.reviews.id, reviewId));
          if (openReports.length) await tx.update(s.reviewReports).set({ status: "actioned", resolvedBy: user.id, resolvedAt: new Date() })
            .where(and(eq(s.reviewReports.reviewId, reviewId), eq(s.reviewReports.status, "open")));
          changed = true;
        } else if (decision === "restore") {
          if (review.isPublished) return { ok: false as const, message: "التقييم منشور بالفعل.", status: 409 };
          await tx.update(s.reviews).set({ isPublished: true }).where(eq(s.reviews.id, reviewId));
          if (openReports.length) await tx.update(s.reviewReports).set({ status: "dismissed", resolvedBy: user.id, resolvedAt: new Date() })
            .where(and(eq(s.reviewReports.reviewId, reviewId), eq(s.reviewReports.status, "open")));
          changed = true;
        } else {
          if (!openReports.length) return { ok: false as const, message: "لا توجد بلاغات مفتوحة لهذا التقييم.", status: 409 };
          await tx.update(s.reviewReports).set({ status: "dismissed", resolvedBy: user.id, resolvedAt: new Date() })
            .where(and(eq(s.reviewReports.reviewId, reviewId), eq(s.reviewReports.status, "open")));
          changed = true;
        }
        return {
          ok: true as const, changed,
          userId: review.userId,
          reviewerId: review.userId,
          productId: review.productId,
          rating: review.rating,
          commentPreview: String(review.reviewText || "").slice(0, 180),
          imageCount: Array.isArray(review.images) ? review.images.length : 0,
          imagePaths: Array.isArray(review.images) ? review.images : [],
          isPublished: decision === "approve" || decision === "restore" ? true : decision === "reject" || decision === "hide" ? false : !!review.isPublished,
        };
      });
      if (!result.ok) return fail(result.message, result.status);
      if (result.changed) {
        if (result.userId && decision !== "dismiss") {
          const title = decision === "approve" ? "تم اعتماد تقييمك" : decision === "reject" ? "لم يتم اعتماد تقييمك" : decision === "hide" ? "تم إخفاء تقييمك" : "تمت إعادة نشر تقييمك";
          const body = decision === "approve" ? "تم اعتماد تقييمك وأصبح ظاهراً في صفحة المنتج. شكراً لمشاركتك تجربتك."
            : decision === "reject" ? "لم يجتز تقييمك المراجعة الإدارية، لذلك تم حذفه."
            : decision === "hide" ? "تم إخفاء تقييمك بعد مراجعة البلاغات الواردة عليه."
            : "راجعت الإدارة البلاغات وقررت إعادة نشر تقييمك.";
          await notify(result.userId, "review_moderated", title, body, "product", result.productId);
        }
        if (decision === "reject") await deleteReviewImagePaths(result.imagePaths);
        const [productInfo, reviewerInfo] = await Promise.all([
          db.select({ nameAr: s.products.nameAr }).from(s.products).where(eq(s.products.id, result.productId)).limit(1),
          result.reviewerId
            ? db.select({ displayName: s.profiles.displayName }).from(s.profiles).where(eq(s.profiles.id, result.reviewerId)).limit(1)
            : Promise.resolve([]),
        ]);
        await audit(user.id, `review.${decision}`, "review", reviewId, {
          decision,
          rating: result.rating,
          productId: result.productId,
          productTitle: productInfo[0]?.nameAr || "منتج",
          reviewerId: result.reviewerId,
          reviewerName: reviewerInfo[0]?.displayName || "عميل",
          actorName: user.displayName || user.email || "مشرف",
          commentPreview: result.commentPreview,
          imageCount: result.imageCount,
        });
      }
      const messages: Record<string, string> = {
        approve: "تم اعتماد التقييم.", reject: "تم رفض التقييم وحذفه.",
        hide: "تم إخفاء التقييم وإغلاق البلاغات المفتوحة المرتبطة به.",
        restore: "تمت إعادة نشر التقييم وإغلاق البلاغات المفتوحة باعتبارها غير مؤيدة.",
        dismiss: "تم إغلاق البلاغات دون تغيير حالة ظهور التقييم.",
      };
      return json({ ok: true, changed: result.changed, decision, isPublished: result.isPublished, message: messages[decision] });
    }

    /* ---- customer requests a merchant space ---- */
    if (action === "requestMerchant") {
      if (user.role !== "customer") return fail("حسابك ليس عميلاً", 400);
      const storeName = String(b.storeName || "").trim();
      if (!storeName) return fail("أدخل اسم المتجر");
      const [ws] = await db.insert(s.workspaces).values({
        name: storeName, slug: "store-" + randomUUID().slice(0, 8), workspaceType: "store", status: "pending",
        ownerUserId: user.id, commissionPercent: 1, city: String(b.city || ""), metadata: { desc: "طلب فتح متجر جديد" },
      }).returning();
      await db.update(s.profiles).set({ role: "merchant", accountType: "merchant", accountStatus: "pending", primaryWorkspaceId: ws.id }).where(eq(s.profiles.id, user.id));
      await db.insert(s.workspaceMembers).values({ workspaceId: ws.id, userId: user.id, memberRole: "owner", status: "pending", invitedBy: user.id });
      await db.insert(s.accountRequests).values({
        userId: user.id, requestedRole: "merchant", workspaceId: ws.id, fullName: user.displayName, phone: user.phone || "",
        note: "طلب تحويل حساب عميل إلى تاجر — بانتظار اعتماد مدير النظام",
      });
      await audit(user.id, "merchant.requested", "workspace", ws.id, { storeName });
      return json({ ok: true, workspace: ws });
    }

    /* ---- merchant / owner edits own store profile ---- */
    if (action === "updateStore") {
      const wsId = String(b.workspaceId || user.primaryWorkspaceId || "");
      if (!wsId) return fail("لا يوجد متجر مرتبط بحسابك", 400);
      const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, wsId)).limit(1);
      if (!ws) return fail("المتجر غير موجود", 404);
      const canEdit = dev || ws.ownerUserId === user.id || hasPerm(perms, "settings.manage", wsId);
      if (!canEdit) return deny("ليس لديك صلاحية تعديل بيانات هذا المتجر");
      const patch: any = { updatedAt: new Date() };
      if (b.name) patch.name = String(b.name).trim();
      if (b.city !== undefined) patch.city = String(b.city);
      if (b.logoUrl !== undefined) patch.logoUrl = String(b.logoUrl) || null;
      if (b.coverUrl !== undefined) patch.coverUrl = String(b.coverUrl) || null;
      const meta: any = { ...((ws.metadata as any) || {}) };
      if (b.description !== undefined) meta.desc = String(b.description);
      patch.metadata = meta;
      const [row] = await db.update(s.workspaces).set(patch).where(eq(s.workspaces.id, wsId)).returning();
      await audit(user.id, "store.updated", "workspace", wsId, { name: patch.name }, wsId);
      return json({ ok: true, workspace: row });
    }

    /* ---- create users / staff ---- */
    if (action === "createUser" || action === "createStaff") {
      const role = String(b.role || (action === "createStaff" ? b.memberRole : "customer"));
      const isStaffRole = STAFF_ROLES.includes(role);
      let workspaceId: string | null = b.workspaceId || null;

      if (action === "createStaff" || isStaffRole) {
        if (!workspaceId) workspaceId = user.primaryWorkspaceId || perms.memberships[0]?.workspaceId || null;
        if (!workspaceId) return fail("حدد مساحة العمل (المتجر)");
        if (!isStaffRole) return fail("دور الموظف غير صحيح");
        const [targetWorkspace] = await db.select({
          id: s.workspaces.id,
          workspaceType: s.workspaces.workspaceType,
          status: s.workspaces.status,
        }).from(s.workspaces).where(eq(s.workspaces.id, workspaceId)).limit(1);
        if (!targetWorkspace || targetWorkspace.workspaceType !== "store" || targetWorkspace.status !== "active") {
          return fail("إضافة الموظفين متاحة للمتاجر النشطة فقط", 409);
        }
        const canTeam = hasPerm(perms, "team.manage", workspaceId);
        if (!canTeam) return deny("ليس لديك صلاحية إضافة موظفين في هذا المتجر (team.manage)");
      } else {
        if (!canManageUsers) return deny("إنشاء المستخدمين يتطلب صلاحية إدارة مستخدمي المنصة");
        if (!dev && ["developer", "admin", "system_admin"].includes(role)) return deny("فقط مطور النظام يمكنه إنشاء حسابات المديرين");
        if (role === "merchant" && !canApproveMerchants) return deny("إنشاء متجر جديد يتطلب صلاحية اعتماد التجار والمتاجر");
        if (role === "merchant" && !String(b.storeName || "").trim()) return fail("أدخل اسم متجر التاجر الجديد");
      }

      const email = String(b.email || "").trim().toLowerCase();
      const password = String(b.password || "").trim();
      if (!String(b.name || "").trim() || !email.includes("@") || !password) return fail("أدخل الاسم وبريداً صحيحاً وكلمة المرور");
      const exists = await db.select({ id: s.profiles.id }).from(s.profiles).where(eq(s.profiles.email, email)).limit(1);
      if (exists.length) return fail("يوجد حساب بهذا البريد مسبقاً", 409);

      const accountType = ["developer", "admin", "system_admin"].includes(role) ? "platform"
        : role === "merchant" ? "merchant" : isStaffRole ? role : "individual";
      const created = await createProfile({
        name: String(b.name).trim(), email, password, phone: String(b.phone || ""), role, accountType,
        accountStatus: "active", createdBy: user.id, primaryWorkspaceId: workspaceId,
      });

      if (role === "merchant" && canApproveMerchants) {
        const settings = await settingsMap();
        const trialDays = Number(settings.trial_days || 30);
        const percent = Number(settings.platform_commission_percent || 1);
        const now = new Date();
        const [ws] = await db.insert(s.workspaces).values({
          name: String(b.storeName).trim(), slug: "store-" + created.id.slice(0, 8), workspaceType: "store", status: "active",
          ownerUserId: created.id, commissionPercent: percent,
          trialStartedAt: now, trialStartsAt: now, trialEndsAt: new Date(now.getTime() + trialDays * 86400000),
          approvedBy: user.id, approvedAt: now, city: String(b.city || ""), metadata: { desc: "متجر معتمد من إدارة أناقة" },
        }).returning();
        await db.update(s.profiles).set({ primaryWorkspaceId: ws.id }).where(eq(s.profiles.id, created.id));
        await db.insert(s.workspaceMembers).values({ workspaceId: ws.id, userId: created.id, memberRole: "owner", status: "active", invitedBy: user.id });
        workspaceId = ws.id;
      }
      if (isStaffRole && workspaceId) {
        await db.insert(s.workspaceMembers).values({ workspaceId, userId: created.id, memberRole: role, status: "active", invitedBy: user.id });
        await db.update(s.profiles).set({ primaryWorkspaceId: workspaceId }).where(eq(s.profiles.id, created.id));
      }
      await audit(user.id, action === "createStaff" ? "staff.created" : "user.created", "profile", created.id, { role, email }, workspaceId);
      return json({ ok: true, user: { id: created.id, name: created.displayName, email: created.email, role: created.role } });
    }

    /* ---- scoped staff permissions: only the store team manager may delegate delegable codes ---- */
    if (action === "grantPermission") {
      const membershipId = String(b.membershipId || "").trim();
      const permissionCode = String(b.permissionCode || "").trim();
      if (!membershipId || !permissionCode) return fail("معرّف العضوية ورمز الصلاحية مطلوبان");
      if (typeof b.allowed !== "boolean") return fail("حدد منح الصلاحية أو سحبها بوضوح");

      const result = await db.transaction(async (tx) => {
        const [mem] = await tx.select({
          id: s.workspaceMembers.id,
          workspaceId: s.workspaceMembers.workspaceId,
          userId: s.workspaceMembers.userId,
          memberRole: s.workspaceMembers.memberRole,
          status: s.workspaceMembers.status,
          workspaceType: s.workspaces.workspaceType,
          workspaceStatus: s.workspaces.status,
        }).from(s.workspaceMembers)
          .innerJoin(s.workspaces, eq(s.workspaces.id, s.workspaceMembers.workspaceId))
          .where(eq(s.workspaceMembers.id, membershipId))
          .for("update")
          .limit(1);
        if (!mem) return { ok: false as const, status: 404, message: "العضوية أو المتجر غير موجود" };
        if (mem.status !== "active" || mem.workspaceType !== "store" || mem.workspaceStatus !== "active") {
          return { ok: false as const, status: 409, message: "لا يمكن تفويض صلاحيات لعضوية أو متجر غير نشط" };
        }
        if (!hasPerm(perms, "team.manage", mem.workspaceId)) {
          return { ok: false as const, status: 403, message: "لا تملك صلاحية إدارة فريق هذا المتجر" };
        }
        if (mem.memberRole === "owner" || !STAFF_ROLES.includes(mem.memberRole)) {
          return { ok: false as const, status: 403, message: "التفويض متاح لموظفي المتجر فقط ولا يغيّر صلاحيات المالك" };
        }
        if (mem.userId === user.id) {
          return { ok: false as const, status: 403, message: "لا يمكن تعديل صلاحيات عضويتك بنفسك" };
        }

        const [target] = await tx.select({ id: s.profiles.id, accountStatus: s.profiles.accountStatus })
          .from(s.profiles).where(eq(s.profiles.id, mem.userId)).for("update").limit(1);
        if (!target || target.accountStatus !== "active") {
          return { ok: false as const, status: 409, message: "لا يمكن تفويض صلاحيات لحساب موظف غير نشط" };
        }

        const [cat] = await tx.select().from(s.permissionCatalog)
          .where(and(eq(s.permissionCatalog.code, permissionCode), eq(s.permissionCatalog.isActive, true)))
          .limit(1);
        if (!cat) return { ok: false as const, status: 400, message: "رمز الصلاحية غير معروف أو غير نشط" };
        if (!cat.delegable || permissionCode.startsWith("platform.")) {
          return { ok: false as const, status: 403, message: "هذه الصلاحية غير قابلة للتفويض من داخل المتجر" };
        }

        await upsertOverride(membershipId, permissionCode, b.allowed, user.id, tx);
        return { ok: true as const, workspaceId: mem.workspaceId };
      });

      if (!result.ok) return fail(result.message, result.status);
      await audit(user.id, "permission.granted", "workspace_member", membershipId,
        { code: permissionCode, allowed: b.allowed }, result.workspaceId);
      return json({ ok: true });
    }

    /* ---- Platform permission grants are assigned by the developer only. ---- */
    if (action === "grantPlatformPermission") {
      if (!dev) return deny("منح أو سحب صلاحيات المنصة من المطوّر فقط");
      const targetUserId = String(b.userId || "");
      const permissionCode = String(b.permissionCode || "");
      if (!targetUserId) return fail("معرّف المدير مطلوب");
      if (typeof b.allowed !== "boolean") return fail("حدد حالة المنحة بوضوح");
      if (!PLATFORM_CODES.includes(permissionCode)) return fail("رمز صلاحية المنصة غير معروف");

      const [target] = await db.select().from(s.profiles)
        .where(eq(s.profiles.id, targetUserId)).limit(1);
      if (!target) return fail("حساب المدير غير موجود", 404);
      if (!["admin","system_admin"].includes(target.role)) {
        return deny("يمكن منح صلاحيات المنصة لحسابات الإدارة فقط");
      }

      const developerCheck: any = await db.execute(sql`
        select exists(
          select 1 from private.developer_accounts where user_id = ${targetUserId}::uuid
        ) as is_developer
      `);
      const developerRows = developerCheck?.rows ?? developerCheck;
      if (developerRows?.[0]?.is_developer) {
        return deny("لا تُدار صلاحيات المطوّر من قائمة منح المديرين");
      }

      const [catalogEntry] = await db.select().from(s.permissionCatalog)
        .where(and(
          eq(s.permissionCatalog.code, permissionCode),
          eq(s.permissionCatalog.isActive, true),
        )).limit(1);
      if (!catalogEntry || catalogEntry.delegable) {
        return deny("الصلاحية ليست من صلاحيات المنصة المحمية");
      }

      const [existingGrant] = await db.select().from(s.platformPermissionGrants)
        .where(and(
          eq(s.platformPermissionGrants.userId, targetUserId),
          eq(s.platformPermissionGrants.permissionCode, permissionCode),
        )).limit(1);

      const now = new Date();
      if (existingGrant) {
        await db.update(s.platformPermissionGrants).set({
          allowed: b.allowed,
          grantedBy: user.id,
          grantedAt: now,
        }).where(and(
          eq(s.platformPermissionGrants.userId, targetUserId),
          eq(s.platformPermissionGrants.permissionCode, permissionCode),
        ));
      } else {
        await db.insert(s.platformPermissionGrants).values({
          userId: targetUserId,
          permissionCode,
          allowed: b.allowed,
          grantedBy: user.id,
          grantedAt: now,
        });
      }

      await audit(user.id, b.allowed ? "platform.permission.granted" : "platform.permission.revoked",
        "platform_permission_grant", targetUserId,
        { permissionCode, allowed: b.allowed });
      return json({ ok: true, userId: targetUserId, permissionCode, allowed: b.allowed });
    }

    /* ---- individual platform actions below use their own delegated grants ---- */

    if (action === "setUserStatus") {
      if (!canManageUsers) return deny("تغيير حالة الحساب يتطلب صلاحية إدارة مستخدمي المنصة");
      const [target] = await db.select().from(s.profiles).where(eq(s.profiles.id, b.userId)).limit(1);
      if (!target) return fail("المستخدم غير موجود", 404);
      if (await isRegisteredDeveloperAccount(target.id)) return deny("حساب المطوّر محمي ولا يمكن تغيير حالته من لوحة المستخدمين");
      if (["developer","admin","system_admin"].includes(target.role) && !dev) return deny("تغيير حالة حساب مدير منصة يتطلب المطوّر");
      if (!["active","pending","suspended","rejected"].includes(String(b.status))) return fail("حالة الحساب غير صحيحة");
      if (target.id === user.id && b.status === "suspended") return deny("لا يمكنك إيقاف حسابك الحالي");
      await db.update(s.profiles).set({ accountStatus: b.status, updatedAt: new Date() }).where(eq(s.profiles.id, b.userId));
      await audit(user.id, "user.status_changed", "profile", b.userId, { status: b.status });
      return json({ ok: true });
    }

    if (action === "resetPassword") {
      if (!canManageUsers) return deny("إعادة تعيين كلمات المرور تتطلب صلاحية إدارة مستخدمي المنصة");
      const [target] = await db.select().from(s.profiles).where(eq(s.profiles.id, b.userId)).limit(1);
      if (!target) return fail("المستخدم غير موجود", 404);
      if ((await isRegisteredDeveloperAccount(target.id) || ["developer","admin","system_admin"].includes(target.role)) && !dev) {
        return deny("إعادة تعيين كلمة مرور حساب المطوّر أو مدير منصة تتطلب المطوّر");
      }
      const pw = String(b.password || "").trim();
      if (pw.length < 6) return fail("كلمة المرور 6 أحرف على الأقل");
      await db.update(s.profiles).set({ passwordHash: await hashPassword(pw), mustChangePassword: true, updatedAt: new Date() }).where(eq(s.profiles.id, b.userId));
      await updateSupabaseAuthPassword(b.userId, pw);
      await audit(user.id, "user.password_reset", "profile", b.userId, {});
      return json({ ok: true });
    }

    if (action === "setUserRole") {
      if (!canManageUsers && !canManagePlatformRoles) return deny("تغيير أدوار المستخدمين يتطلب صلاحية إدارة المستخدمين أو الأدوار");
      if (!dev && ["developer", "admin", "system_admin"].includes(b.role)) return deny("تعيين أدوار المنصة (مطور/مدير) من مطور النظام فقط");
      const [target] = await db.select().from(s.profiles).where(eq(s.profiles.id, b.userId)).limit(1);
      if (!target) return fail("المستخدم غير موجود", 404);
      if (await isRegisteredDeveloperAccount(target.id)) return deny("حساب المطوّر محمي من تغيير الدور أو نوع الحساب");
      const allowedRoles = ["customer","merchant","sales_manager","sales_employee","marketing_manager","marketing_employee","admin","system_admin","developer"];
      if (!allowedRoles.includes(String(b.role))) return fail("الدور المطلوب غير صالح");
      if (["developer","admin","system_admin"].includes(target.role) && !dev) return deny("تعديل رتبة مدير منصة يتطلب المطوّر");
      if (STAFF_ROLES.includes(String(b.role))) {
        return deny("تغيير أدوار موظفي المتجر يتم من خلال طلب الانضمام أو إدارة فريق المتجر المرتبط به");
      }
      if (b.role === "merchant" && target.role !== "merchant") {
        if (!canApproveMerchants) return deny("ترقية المستخدم إلى تاجر تتطلب صلاحية اعتماد التجار والمتاجر");
        const [approvedStore] = await db.select({ id: s.workspaces.id }).from(s.workspaces)
          .where(and(
            eq(s.workspaces.ownerUserId, target.id),
            eq(s.workspaces.workspaceType, "store"),
            eq(s.workspaces.status, "active"),
          )).limit(1);
        if (!approvedStore) return deny("لا يمكن تغيير الدور إلى تاجر قبل اعتماد متجره من مسار طلبات التجار");
      }
      const accountType = ["developer", "admin", "system_admin"].includes(b.role) ? "platform"
        : b.role === "merchant" ? "merchant" : STAFF_ROLES.includes(b.role) ? b.role : "individual";
      await db.update(s.profiles).set({ role: b.role, accountType, updatedAt: new Date() }).where(eq(s.profiles.id, b.userId));
      await audit(user.id, "user.role_changed", "profile", b.userId, { from: target.role, to: b.role });
      return json({ ok: true });
    }

    if (action === "approveWorkspace") {
      if (!canApproveMerchants) return deny("اعتماد المتاجر يتطلب صلاحية اعتماد التجار والمتاجر");
      const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, b.workspaceId)).limit(1);
      if (!ws) return fail("المتجر غير موجود", 404);
      if (ws.workspaceType !== "store" || !["pending","pending_review","suspended"].includes(ws.status)) {
        return fail("حالة المتجر لا تسمح بالاعتماد أو إعادة التفعيل من هذا المسار", 409);
      }

      const settings = await settingsMap();
      const trialDays = Math.max(1, Math.min(365, Number(settings.trial_days || 30)));
      const percent = Number(settings.platform_commission_percent || 1);
      const now = new Date();
      const trialStart = new Date(ws.trialStartsAt || ws.trialStartedAt || ws.approvedAt || now);
      const existingTrialEnd = ws.trialEndsAt ? new Date(ws.trialEndsAt) : null;
      const trialEnds = existingTrialEnd && existingTrialEnd > trialStart
        ? existingTrialEnd
        : new Date(trialStart.getTime() + trialDays * 86400000);

      await db.transaction(async (tx) => {
        await tx.update(s.workspaces).set({
          status: "active", approvedBy: user.id, approvedAt: now,
          trialStartedAt: trialStart, trialStartsAt: trialStart, trialEndsAt: trialEnds,
          commissionPercent: ws.commissionPercent ? Number(ws.commissionPercent) : percent,
          updatedAt: now,
        }).where(eq(s.workspaces.id, ws.id));

        await tx.update(s.profiles).set({
          accountStatus: "active", role: "merchant", accountType: "merchant",
          primaryWorkspaceId: ws.id, isVerified: true,
          approvedBy: user.id, approvedAt: now, updatedAt: now,
        }).where(eq(s.profiles.id, ws.ownerUserId));

        // Activate/create only the owner membership. Do not reactivate employee memberships.
        await tx.insert(s.workspaceMembers).values({
          workspaceId: ws.id, userId: ws.ownerUserId, memberRole: "owner",
          status: "active", invitedBy: user.id,
        }).onConflictDoUpdate({
          target: [s.workspaceMembers.workspaceId, s.workspaceMembers.userId],
          set: { memberRole: "owner", status: "active", invitedBy: user.id },
        });

        await tx.update(s.accountRequests).set({
          status: "approved", reviewedBy: user.id, reviewedAt: now,
        }).where(and(
          eq(s.accountRequests.workspaceId, ws.id),
          eq(s.accountRequests.requestedRole, "merchant"),
          eq(s.accountRequests.status, "pending"),
        ));
      });

      await notify(ws.ownerUserId, "merchant_approved", "تم اعتماد متجرك",
        `مبروك! تم اعتماد متجر "${ws.name}" وبدأت فترة التجربة المجانية ${trialDays} يوماً بدون عمولة.`,
        "workspace", ws.id);
      await audit(user.id, "merchant.approved", "workspace", ws.id, { trialEndsAt: trialEnds });
      return json({ ok: true });
    }

    if (action === "setWorkspaceStatus") {
      if (!canApproveMerchants) return deny("تغيير حالة المتجر يتطلب صلاحية اعتماد التجار والمتاجر");
      if (!["active","pending","suspended","closed"].includes(String(b.status))) return fail("حالة المتجر غير صحيحة");
      const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, b.workspaceId)).limit(1);
      if (!ws) return fail("المتجر غير موجود", 404);
      if (b.status === "active" && ws.status !== "active") {
        return fail("إعادة تفعيل متجر متوقف أو قيد الانتظار يجب أن تمر بمسار اعتماد المتجر لمزامنة فترة التجربة وعضوية المالك", 409);
      }
      await db.update(s.workspaces).set({ status: b.status, updatedAt: new Date() }).where(eq(s.workspaces.id, ws.id));
      if (b.status === "suspended") await db.update(s.profiles).set({ accountStatus: "suspended" }).where(eq(s.profiles.id, ws.ownerUserId));
      if (b.status === "active") await db.update(s.profiles).set({ accountStatus: "active" }).where(eq(s.profiles.id, ws.ownerUserId));
      await audit(user.id, "merchant.status_changed", "workspace", ws.id, { status: b.status });
      return json({ ok: true });
    }

    if (action === "setWorkspaceCommission") {
      if (!dev) return deny("نسبة عمولة المنصة يحددها مطور النظام فقط");
      const percent = Math.max(0, Math.min(20, Number(b.percent)));
      if (isNaN(percent)) return fail("نسبة غير صحيحة");
      await db.update(s.workspaces).set({ commissionPercent: percent, updatedAt: new Date() }).where(eq(s.workspaces.id, b.workspaceId));
      await audit(user.id, "commission.rate_changed", "workspace", b.workspaceId, { percent });
      return json({ ok: true });
    }

    if (action === "extendTrial") {
      if (!canApproveMerchants) return deny("تمديد فترة التجربة يتطلب صلاحية اعتماد التجار والمتاجر");
      const workspaceId = String(b.workspaceId || "").trim();
      if (!workspaceId) return fail("معرّف المتجر مطلوب");
      const [ws] = await db.select().from(s.workspaces)
        .where(eq(s.workspaces.id, workspaceId)).limit(1);
      if (!ws || ws.workspaceType !== "store") return fail("المتجر غير موجود", 404);
      const days = b.days === undefined || b.days === null || b.days === ""
        ? 30
        : Number.parseInt(String(b.days), 10);
      if (!Number.isInteger(days) || days < 1 || days > 365) {
        return fail("مدة التمديد يجب أن تكون من يوم واحد إلى 365 يوماً");
      }
      const now = new Date();
      const trialStart = ws.trialStartsAt || ws.trialStartedAt || now;
      const base = ws.trialEndsAt && new Date(ws.trialEndsAt) > now ? new Date(ws.trialEndsAt) : now;
      const ends = new Date(base.getTime() + days * 86400000);
      await db.update(s.workspaces).set({
        trialStartsAt: trialStart, trialStartedAt: trialStart, trialEndsAt: ends, updatedAt: now,
      }).where(eq(s.workspaces.id, ws.id));
      await audit(user.id, "merchant.trial_extended", "workspace", ws.id, { days, trialEndsAt: ends });
      return json({ ok: true, trialEndsAt: ends });
    }

    if (action === "reviewRequest") {
      const requestId = String(b.requestId || "");
      if (!requestId) return fail("معرّف الطلب مطلوب");
      const reviewed = await db.transaction(async (tx) => {
        const [r] = await tx.select().from(s.accountRequests)
          .where(eq(s.accountRequests.id, requestId))
          .for("update")
          .limit(1);
        if (!r) return { ok: false, message: "الطلب غير موجود", status: 404 };
        if (r.status !== "pending") return { ok: false, message: "تمت مراجعة هذا الطلب مسبقاً", status: 409 };

        const now = new Date();
        const note = String(b.note || "").slice(0, 1000);

        if (r.requestedRole === "merchant") {
          if (!canApproveMerchants) {
            return { ok: false, message: "اعتماد التاجر يتطلب صلاحية اعتماد التجار والمتاجر", status: 403 };
          }

          let ws: any = null;
          let trialStart: Date | null = null;
          let trialEnd: Date | null = null;

          if (r.workspaceId) {
            const [store] = await tx.select().from(s.workspaces)
              .where(eq(s.workspaces.id, r.workspaceId))
              .for("update")
              .limit(1);
            ws = store;
            if (!ws || ws.workspaceType !== "store" || ws.ownerUserId !== r.userId) {
              return { ok: false, message: "طلب التاجر غير مرتبط بمتجر يملكه صاحب الطلب", status: 409 };
            }
            if (!["pending", "pending_review"].includes(ws.status)) {
              return { ok: false, message: "حالة المتجر لا تسمح باعتماده من هذا الطلب", status: 409 };
            }

            const [trialSetting] = await tx.select().from(s.storeSettings)
              .where(eq(s.storeSettings.key, "trial_days"))
              .limit(1);
            const trialDays = Math.max(1, Math.min(365, Number(trialSetting?.value ?? 30) || 30));
            trialStart = new Date(ws.trialStartsAt || ws.trialStartedAt || ws.approvedAt || now);
            const existingEnd = ws.trialEndsAt ? new Date(ws.trialEndsAt) : null;
            trialEnd = existingEnd && existingEnd > trialStart
              ? existingEnd
              : new Date(trialStart.getTime() + trialDays * 86400000);
          }

          if (b.approve) {
            if (ws && trialStart && trialEnd) {
              await tx.update(s.workspaces).set({
                status: "active",
                approvedBy: user.id,
                approvedAt: now,
                trialStartedAt: trialStart,
                trialStartsAt: trialStart,
                trialEndsAt: trialEnd,
                updatedAt: now,
              }).where(eq(s.workspaces.id, ws.id));

              await tx.insert(s.workspaceMembers).values({
                workspaceId: ws.id,
                userId: r.userId,
                memberRole: "owner",
                status: "active",
                invitedBy: user.id,
              }).onConflictDoUpdate({
                target: [s.workspaceMembers.workspaceId, s.workspaceMembers.userId],
                set: { memberRole: "owner", status: "active", invitedBy: user.id },
              });
            }

            const profilePatch: any = {
              role: "merchant",
              accountType: "merchant",
              accountStatus: "active",
              isVerified: true,
              updatedAt: now,
            };
            if (r.workspaceId) profilePatch.primaryWorkspaceId = r.workspaceId;
            await tx.update(s.profiles).set(profilePatch).where(eq(s.profiles.id, r.userId));
          } else {
            // The applicant requested a merchant workspace from a customer account.
            // Rejection restores customer access instead of locking the account.
            await tx.update(s.profiles).set({
              role: "customer",
              accountType: "individual",
              accountStatus: "active",
              primaryWorkspaceId: null,
              updatedAt: now,
            }).where(eq(s.profiles.id, r.userId));

            if (ws) {
              await tx.update(s.workspaces).set({ status: "closed", updatedAt: now })
                .where(eq(s.workspaces.id, ws.id));
              await tx.update(s.workspaceMembers).set({ status: "removed" })
                .where(and(
                  eq(s.workspaceMembers.workspaceId, ws.id),
                  eq(s.workspaceMembers.userId, r.userId),
                  eq(s.workspaceMembers.status, "pending"),
                ));
            }
          }
        } else if (STAFF_ROLES.includes(r.requestedRole)) {
          if (!r.workspaceId) {
            return { ok: false, message: "طلب الموظف يجب أن يكون مرتبطاً بمتجر محدد", status: 409 };
          }
          const allowed = dev || canManageUsers || hasPerm(perms, "team.manage", r.workspaceId);
          if (!allowed) return { ok: false, message: "لا تملك صلاحية مراجعة طلب فريق هذا المتجر", status: 403 };

          const [store] = await tx.select().from(s.workspaces)
            .where(eq(s.workspaces.id, r.workspaceId))
            .for("update")
            .limit(1);
          if (!store || store.workspaceType !== "store" || store.status !== "active") {
            return { ok: false, message: "لا يمكن اعتماد موظف في متجر غير نشط", status: 409 };
          }

          if (b.approve) {
            // A re-approved membership must not silently inherit stale delegated grants.
            const [previousMembership] = await tx.select({ id: s.workspaceMembers.id })
              .from(s.workspaceMembers)
              .where(and(
                eq(s.workspaceMembers.workspaceId, r.workspaceId),
                eq(s.workspaceMembers.userId, r.userId),
              ))
              .for("update")
              .limit(1);
            if (previousMembership) {
              await tx.delete(s.workspaceMemberPermissions)
                .where(eq(s.workspaceMemberPermissions.membershipId, previousMembership.id));
            }

            await tx.insert(s.workspaceMembers).values({
              workspaceId: r.workspaceId,
              userId: r.userId,
              memberRole: r.requestedRole,
              status: "active",
              invitedBy: user.id,
            }).onConflictDoUpdate({
              target: [s.workspaceMembers.workspaceId, s.workspaceMembers.userId],
              set: { memberRole: r.requestedRole, status: "active", invitedBy: user.id },
            });

            await tx.update(s.profiles).set({
              role: r.requestedRole,
              accountType: r.requestedRole,
              accountStatus: "active",
              primaryWorkspaceId: r.workspaceId,
              updatedAt: now,
            }).where(eq(s.profiles.id, r.userId));
          }
          // Rejecting a store-team request does not suspend the applicant's customer account.
        } else {
          return { ok: false, message: "نوع طلب الحساب غير مدعوم", status: 400 };
        }

        const [updatedRequest] = await tx.update(s.accountRequests).set({
          status: b.approve ? "approved" : "rejected",
          reviewedBy: user.id,
          reviewedAt: now,
          reviewNote: note,
        }).where(and(
          eq(s.accountRequests.id, r.id),
          eq(s.accountRequests.status, "pending"),
        )).returning({ id: s.accountRequests.id });

        if (!updatedRequest) return { ok: false, message: "تمت مراجعة الطلب من مستخدم آخر", status: 409 };
        return { ok: true, requestId: r.id, userId: r.userId, requestedRole: r.requestedRole, workspaceId: r.workspaceId, approved: !!b.approve };
      });

      if (!reviewed.ok) return fail(reviewed.message, reviewed.status);
      await audit(user.id, "account_request.reviewed", "account_request", reviewed.requestId, {
        requestedRole: reviewed.requestedRole,
        workspaceId: reviewed.workspaceId,
        approve: reviewed.approved,
      }, reviewed.workspaceId);
      if (reviewed.approved && reviewed.requestedRole === "merchant") {
        await notify(reviewed.userId, "merchant_approved", "تم اعتماد متجرك",
          "تم اعتماد متجرك وبدأت فترة التجربة المجانية.", "workspace", reviewed.workspaceId || undefined);
      }
      return json({ ok: true });
    }

    if (action === "updateSettings") {
      if (!dev) return deny("إعدادات المنصة (العمولة/التجربة) من مطور النظام فقط");
      if (b.commissionPercent !== undefined) await setSetting("platform_commission_percent", Number(b.commissionPercent));
      if (b.trialDays !== undefined) await setSetting("trial_days", parseInt(b.trialDays));
      if (b.freeShippingThreshold !== undefined) await setSetting("free_shipping_threshold_yer", parseInt(b.freeShippingThreshold));
      if (b.shippingFee !== undefined) await setSetting("shipping_fee_yer", parseInt(b.shippingFee));
      await audit(user.id, "platform.settings_updated", "store_settings", null, { commissionPercent: b.commissionPercent, trialDays: b.trialDays });
      return json({ ok: true, settings: await settingsMap() });
    }

    if (action === "settleCommission") {
      if (!canSettleCommissions) return deny("تسوية العمولات تتطلب صلاحية تسوية عمولات المنصة");

      let workspaceId = String(b.workspaceId || b.storeId || "");
      const commissionId = String(b.commissionId || "");
      if (!workspaceId && commissionId) {
        const linkedResult: any = await db.execute(sql`
          select workspace_id
            from public.platform_fees
           where id = ${commissionId}::uuid
          union all
          select workspace_id
            from public.platform_commissions
           where id = ${commissionId}::uuid
          limit 1
        `);
        const linkedRows = linkedResult?.rows ?? linkedResult;
        workspaceId = String(linkedRows?.[0]?.workspace_id || "");
      }
      if (!workspaceId) return fail("حدد المتجر المراد تسوية عمولاته", 400);

      const [store] = await db.select({ id: s.workspaces.id, workspaceType: s.workspaces.workspaceType })
        .from(s.workspaces).where(eq(s.workspaces.id, workspaceId)).limit(1);
      if (!store || store.workspaceType !== "store") return fail("المتجر غير موجود", 404);

      const reference = String(b.reference || ("ANQ-" + randomUUID())).trim().slice(0,120);
      if (!reference) return fail("مرجع التسوية مطلوب", 400);

      try {
        const settlementId = await db.transaction(async (tx) => {
          // The protected SQL routine checks the actual developer/platform grant
          // using the same authenticated identity as this custom API session.
          await tx.execute(sql`
            select set_config('request.jwt.claim.sub', ${user.id}::text, true)
          `);
          const result: any = await tx.execute(sql`
            select public.settle_platform_fees(${workspaceId}::uuid, ${reference}) as settlement_id
          `);
          const rows = result?.rows ?? result;
          return rows?.[0]?.settlement_id as string | undefined;
        });
        if (!settlementId) return fail("لم تُنشأ التسوية؛ تحقق من وجود عمولات مستحقة للمتجر", 409);
        await audit(user.id, "platform_fees.settled", "store_settlement", settlementId,
          { workspaceId, reference }, workspaceId);
        return json({
          ok: true,
          settlementId,
          workspaceId,
          reference,
          message: "تم إنشاء تسوية فعلية لجميع العمولات المستحقة في هذا المتجر مع احتساب أرصدة عكس المرتجعات.",
        });
      } catch (error) {
        const message = (error as Error)?.message || "تعذر تنفيذ التسوية";
        return fail(message, message.includes("no accrued fees") ? 409 : 400);
      }
    }

    return fail("إجراء إداري غير معروف", 400);
  } catch (e) {
    console.error("admin action failed", action, e);
    return fail((e as Error)?.message || "حدث خطأ", 500);
  }
}

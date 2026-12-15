// Admin & team workspace: users, approvals, merchants, staff permissions, commissions, settings, audit.
import { eq, and, desc, inArray } from "npm:drizzle-orm@0.45.2";
import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import * as s from "./schema.ts";
import {
  json, fail, readBody, currentUser, getPermissions, hasPerm, isDeveloper, isPlatform, audit, notify,
  trialInfo, settingsMap, setSetting, createProfile, hashPassword, updateSupabaseAuthPassword, STAFF_ROLES,
} from "./core.ts";

export async function adminRoute(req: Request): Promise<Response> {
  if (req.method === "GET") return adminGet(req);
  if (req.method === "POST") return adminPost(req);
  return fail("الطريقة غير مدعومة", 405);
}

async function upsertOverride(membershipId: string, code: string, allowed: boolean, grantedBy: string) {
  const [found] = await db.select().from(s.workspaceMemberPermissions)
    .where(and(eq(s.workspaceMemberPermissions.membershipId, membershipId), eq(s.workspaceMemberPermissions.permissionCode, code)))
    .limit(1);
  if (found) {
    await db.update(s.workspaceMemberPermissions).set({ allowed, grantedBy, updatedAt: new Date() })
      .where(and(eq(s.workspaceMemberPermissions.membershipId, membershipId), eq(s.workspaceMemberPermissions.permissionCode, code)));
  } else {
    await db.insert(s.workspaceMemberPermissions).values({ membershipId, permissionCode: code, allowed, grantedBy });
  }
}

/* ======================= GET ======================= */
async function adminGet(req: Request): Promise<Response> {
  const user = await currentUser(req);
  if (!user) return fail("سجّل الدخول أولاً", 401);
  const perms = await getPermissions(user);
  const dev = isDeveloper(user);
  const plat = isPlatform(user);
  if (!plat && !hasPerm(perms, "team.manage") && !(user.role === "merchant" || STAFF_ROLES.includes(user.role))) {
    return fail("لوحة الإدارة للمطور ومدير النظام والتجار فقط", 403);
  }

  const allUsers = await db.select().from(s.profiles).orderBy(desc(s.profiles.createdAt));
  const visibleUsers = dev ? allUsers : allUsers.filter((u) => u.role !== "developer");
  const allWs = await db.select().from(s.workspaces).orderBy(desc(s.workspaces.createdAt));
  const scopedWs = plat ? allWs : allWs.filter((w) => perms.memberships.some((m: any) => m.workspaceId === w.id) || w.id === user.primaryWorkspaceId);

  const enrichedUsers: any[] = [];
  for (const u of visibleUsers) {
    const [mem] = await db.select().from(s.workspaceMembers).where(eq(s.workspaceMembers.userId, u.id)).limit(1);
    const ws = u.primaryWorkspaceId ? allWs.find((w) => w.id === u.primaryWorkspaceId) : undefined;
    enrichedUsers.push({
      id: u.id, name: u.displayName || "", email: u.email || "", phone: u.phone || "", role: u.role,
      accountType: u.accountType, accountStatus: u.accountStatus, avatarColor: u.avatarColor,
      primaryWorkspaceId: u.primaryWorkspaceId || "", workspaceName: ws?.name || "", memberRole: mem?.memberRole || "",
      createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
    });
  }

  const enrichedWs: any[] = [];
  for (const w of scopedWs) {
    const owner = allUsers.find((u) => u.id === w.ownerUserId);
    const prods = await db.select({ id: s.products.id }).from(s.products).where(eq(s.products.storeId, w.id));
    const wsOrders = await db.select().from(s.orders).where(eq(s.orders.storeId, w.id));
    const t = trialInfo(w);
    enrichedWs.push({
      id: w.id, name: w.name, slug: w.slug || "", status: w.status, city: w.city || "", logoUrl: w.logoUrl || "",
      ownerName: owner?.displayName || "", ownerEmail: owner?.email || "", ownerId: w.ownerUserId,
      trialStartedAt: w.trialStartedAt, trialEndsAt: w.trialEndsAt, inTrial: t.inTrial, trialDaysLeft: t.daysLeft,
      commissionPercent: Number(w.commissionPercent ?? 1), productsCount: prods.length, ordersCount: wsOrders.length,
      revenue: wsOrders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + Number(o.subtotalYer || 0), 0),
      createdAt: w.createdAt,
    });
  }

  let commissions: any[] = [];
  let commissionTotals = { due: 0, waivedCount: 0, gross: 0, count: 0 };
  if (plat) {
    const rows = await db.select().from(s.platformCommissions).orderBy(desc(s.platformCommissions.createdAt)).limit(100);
    for (const c of rows) {
      const [o] = c.orderId ? await db.select().from(s.orders).where(eq(s.orders.id, c.orderId)).limit(1) : [];
      const ws = allWs.find((w) => w.id === c.workspaceId);
      commissions.push({ ...c, orderNumber: o?.orderNumber || "", workspaceName: ws?.name || "" });
    }
    const allC = await db.select().from(s.platformCommissions);
    commissionTotals = {
      due: allC.filter((c) => !c.duringTrial).reduce((sum, c) => sum + Number(c.commissionAmountYer), 0),
      waivedCount: allC.filter((c) => c.duringTrial).length,
      gross: allC.reduce((sum, c) => sum + Number(c.grossAmountYer), 0),
      count: allC.length,
    };
  } else {
    const myWs = scopedWs.map((w) => w.id);
    if (myWs.length) {
      const rows = await db.select().from(s.platformCommissions).where(inArray(s.platformCommissions.workspaceId, myWs)).orderBy(desc(s.platformCommissions.createdAt)).limit(50);
      commissions = rows.map((c) => ({ ...c, workspaceName: allWs.find((w) => w.id === c.workspaceId)?.name || "" }));
      commissionTotals = {
        due: rows.filter((c) => !c.duringTrial).reduce((sum, c) => sum + Number(c.commissionAmountYer), 0),
        waivedCount: rows.filter((c) => c.duringTrial).length,
        gross: rows.reduce((sum, c) => sum + Number(c.grossAmountYer), 0),
        count: rows.length,
      };
    }
  }

  const catalog = await db.select().from(s.permissionCatalog).orderBy(s.permissionCatalog.code);
  const rolePerms = await db.select().from(s.workspaceRolePermissions);
  const scopedIds = scopedWs.map((w) => w.id);
  const members = plat
    ? await db.select().from(s.workspaceMembers).orderBy(desc(s.workspaceMembers.createdAt))
    : (scopedIds.length ? await db.select().from(s.workspaceMembers).where(inArray(s.workspaceMembers.workspaceId, scopedIds)) : []);
  const memberIds = members.map((m) => m.id);
  const memberOverrides = memberIds.length
    ? await db.select().from(s.workspaceMemberPermissions).where(inArray(s.workspaceMemberPermissions.membershipId, memberIds))
    : [];
  const requests = plat ? await db.select().from(s.accountRequests).orderBy(desc(s.accountRequests.createdAt)).limit(50) : [];

  let auditRows: any[] = [];
  if (dev || (plat && hasPerm(perms, "platform.audit.view"))) {
    try {
      const rows = await db.select().from(s.auditLog).orderBy(desc(s.auditLog.createdAt)).limit(60);
      auditRows = rows.map((r) => ({ ...r, actorName: allUsers.find((u) => u.id === r.actorUserId)?.displayName || "النظام" }));
    } catch (e) {
      console.error("audit read failed", e);
    }
  }

  const settings = await settingsMap();
  const allOrders = await db.select().from(s.orders).orderBy(desc(s.orders.createdAt)).limit(200);

  return json({
    me: { role: user.role, isDeveloper: dev, isAdmin: isPlatform(user) && !dev, permissions: perms.all },
    users: enrichedUsers,
    workspaces: enrichedWs,
    commissions,
    commissionTotals,
    catalog,
    rolePerms,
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
      pendingMerchants: allWs.filter((w) => w.status === "pending").length,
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
  const deny = (m: string) => fail(m, 403);

  try {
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
      const canEdit = plat || ws.ownerUserId === user.id || hasPerm(perms, "settings.manage", wsId);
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
        const canTeam = plat || hasPerm(perms, "team.manage", workspaceId);
        if (!canTeam) return deny("ليس لديك صلاحية إضافة موظفين في هذا المتجر (team.manage)");
        if (!isStaffRole) return fail("دور الموظف غير صحيح");
      } else {
        if (!plat) return deny("إنشاء المستخدمين بصلاحيات المنصة فقط");
        if (!dev && ["developer", "admin", "system_admin"].includes(role)) return deny("فقط مطور النظام يمكنه إنشاء حسابات المديرين");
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

      if (role === "merchant" && plat) {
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

    /* ---- merchant grants delegable permissions to own staff ---- */
    if (action === "grantPermission" && !plat) {
      const membershipId = String(b.membershipId || "");
      const [mem] = await db.select().from(s.workspaceMembers).where(eq(s.workspaceMembers.id, membershipId)).limit(1);
      if (!mem) return fail("العضوية غير موجودة", 404);
      if (!hasPerm(perms, "team.manage", mem.workspaceId)) return deny("ليس لديك صلاحية إدارة صلاحيات الفريق");
      const [cat] = await db.select().from(s.permissionCatalog).where(eq(s.permissionCatalog.code, String(b.permissionCode))).limit(1);
      if (!cat) return fail("صلاحية غير معروفة");
      if (!cat.delegable) return deny("هذه الصلاحية غير قابلة للتفويض من التاجر — يمكن منحها من مدير النظام فقط");
      await upsertOverride(membershipId, String(b.permissionCode), !!b.allowed, user.id);
      await audit(user.id, "permission.granted", "workspace_member", membershipId, { code: b.permissionCode, allowed: !!b.allowed }, mem.workspaceId);
      return json({ ok: true });
    }

    if (!plat) return deny("هذا الإجراء بصلاحيات مدير النظام أو مطور النظام فقط");

    /* ---- platform-only actions ---- */
    if (action === "setUserStatus") {
      const [target] = await db.select().from(s.profiles).where(eq(s.profiles.id, b.userId)).limit(1);
      if (!target) return fail("المستخدم غير موجود", 404);
      if (target.role === "developer" && !dev) return deny("لا يمكن لمدير النظام تعديل حساب مطور النظام");
      if (target.role === "developer" && b.status !== "active") return deny("حساب مطور النظام محمي ولا يمكن إيقافه");
      if (target.id === user.id && b.status === "suspended") return deny("لا يمكنك إيقاف حسابك الحالي");
      await db.update(s.profiles).set({ accountStatus: b.status, updatedAt: new Date() }).where(eq(s.profiles.id, b.userId));
      await audit(user.id, "user.status_changed", "profile", b.userId, { status: b.status });
      return json({ ok: true });
    }

    if (action === "resetPassword") {
      const [target] = await db.select().from(s.profiles).where(eq(s.profiles.id, b.userId)).limit(1);
      if (!target) return fail("المستخدم غير موجود", 404);
      if (target.role === "developer" && !dev) return deny("فقط مطور النظام يعيد تعيين كلمات مرور المطورين");
      const pw = String(b.password || "").trim();
      if (pw.length < 6) return fail("كلمة المرور 6 أحرف على الأقل");
      await db.update(s.profiles).set({ passwordHash: await hashPassword(pw), mustChangePassword: true, updatedAt: new Date() }).where(eq(s.profiles.id, b.userId));
      await updateSupabaseAuthPassword(b.userId, pw);
      await audit(user.id, "user.password_reset", "profile", b.userId, {});
      return json({ ok: true });
    }

    if (action === "setUserRole") {
      if (!dev && ["developer", "admin", "system_admin"].includes(b.role)) return deny("تعيين أدوار المنصة (مطور/مدير) من مطور النظام فقط");
      const [target] = await db.select().from(s.profiles).where(eq(s.profiles.id, b.userId)).limit(1);
      if (!target) return fail("المستخدم غير موجود", 404);
      if (target.role === "developer" && !dev) return deny("لا يمكن تعديل دور مطور النظام");
      const accountType = ["developer", "admin", "system_admin"].includes(b.role) ? "platform"
        : b.role === "merchant" ? "merchant" : STAFF_ROLES.includes(b.role) ? b.role : "individual";
      await db.update(s.profiles).set({ role: b.role, accountType, updatedAt: new Date() }).where(eq(s.profiles.id, b.userId));
      await audit(user.id, "user.role_changed", "profile", b.userId, { from: target.role, to: b.role });
      return json({ ok: true });
    }

    if (action === "approveWorkspace") {
      const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, b.workspaceId)).limit(1);
      if (!ws) return fail("المتجر غير موجود", 404);
      const settings = await settingsMap();
      const trialDays = Number(settings.trial_days || 30);
      const percent = Number(settings.platform_commission_percent || 1);
      const now = new Date();
      const trialStart = ws.trialStartsAt || ws.trialStartedAt || ws.approvedAt || now;
      const trialStartDate = new Date(trialStart);
      const existingTrialEnd = ws.trialEndsAt ? new Date(ws.trialEndsAt) : null;
      const trialEnds = existingTrialEnd && existingTrialEnd > trialStartDate
        ? existingTrialEnd
        : new Date(trialStartDate.getTime() + trialDays * 86400000);
      await db.update(s.workspaces).set({
        status: "active", approvedBy: user.id, approvedAt: now,
        trialStartedAt: trialStartDate, trialStartsAt: trialStartDate, trialEndsAt: trialEnds,
        commissionPercent: ws.commissionPercent ? Number(ws.commissionPercent) : percent, updatedAt: now,
      }).where(eq(s.workspaces.id, ws.id));
      await db.update(s.profiles).set({ accountStatus: "active", role: "merchant", accountType: "merchant", approvedBy: user.id, approvedAt: now }).where(eq(s.profiles.id, ws.ownerUserId));
      await db.update(s.workspaceMembers).set({ status: "active" }).where(eq(s.workspaceMembers.workspaceId, ws.id));
      await db.update(s.accountRequests).set({ status: "approved", reviewedBy: user.id, reviewedAt: now }).where(eq(s.accountRequests.workspaceId, ws.id));
      await notify(ws.ownerUserId, "merchant_approved", "تم اعتماد متجرك", `مبروك! تم اعتماد متجر "${ws.name}" وبدأت فترة التجربة المجانية ${trialDays} يوماً بدون عمولة.`, "workspace", ws.id);
      await audit(user.id, "merchant.approved", "workspace", ws.id, { trialEndsAt: trialEnds });
      return json({ ok: true });
    }

    if (action === "setWorkspaceStatus") {
      const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, b.workspaceId)).limit(1);
      if (!ws) return fail("المتجر غير موجود", 404);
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
      const days = Math.max(1, Math.min(365, parseInt(b.days) || 30));
      const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, b.workspaceId)).limit(1);
      if (!ws) return fail("المتجر غير موجود", 404);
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

    if (action === "grantPermission") {
      const membershipId = String(b.membershipId || "");
      const [mem] = await db.select().from(s.workspaceMembers).where(eq(s.workspaceMembers.id, membershipId)).limit(1);
      if (!mem) return fail("العضوية غير موجودة", 404);
      await upsertOverride(membershipId, String(b.permissionCode), !!b.allowed, user.id);
      await audit(user.id, "permission.granted", "workspace_member", membershipId, { code: b.permissionCode, allowed: !!b.allowed }, mem.workspaceId);
      return json({ ok: true });
    }

    if (action === "reviewRequest") {
      const [r] = await db.select().from(s.accountRequests).where(eq(s.accountRequests.id, b.requestId)).limit(1);
      if (!r) return fail("الطلب غير موجود", 404);
      await db.update(s.accountRequests).set({
        status: b.approve ? "approved" : "rejected", reviewedBy: user.id, reviewedAt: new Date(), reviewNote: String(b.note || ""),
      }).where(eq(s.accountRequests.id, r.id));
      if (b.approve && r.workspaceId) {
        const [ws] = await db.select().from(s.workspaces).where(eq(s.workspaces.id, r.workspaceId)).limit(1);
        if (ws) {
          const settings = await settingsMap();
          const trialDays = Math.max(1, Math.min(365, Number(settings.trial_days || 30)));
          const now = new Date();
          const trialStart = ws.trialStartsAt || ws.trialStartedAt || ws.approvedAt || now;
          const trialStartDate = new Date(trialStart);
          const currentTrialEnd = ws.trialEndsAt ? new Date(ws.trialEndsAt) : null;
          const trialEnd = currentTrialEnd && currentTrialEnd > trialStartDate
            ? currentTrialEnd
            : new Date(trialStartDate.getTime() + trialDays * 86400000);
          await db.update(s.workspaces).set({
            status: "active",
            approvedBy: user.id,
            approvedAt: now,
            trialStartedAt: trialStartDate,
            trialStartsAt: trialStartDate,
            trialEndsAt: trialEnd,
            updatedAt: now,
          }).where(eq(s.workspaces.id, ws.id));
          await db.update(s.profiles).set({ accountStatus: "active", role: "merchant", accountType: "merchant" }).where(eq(s.profiles.id, ws.ownerUserId));
          await db.update(s.workspaceMembers).set({ status: "active" }).where(eq(s.workspaceMembers.workspaceId, ws.id));
        }
      }
      await audit(user.id, "account_request.reviewed", "account_request", r.id, { approve: !!b.approve });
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
      if (!dev) return deny("تسوية العمولات من مطور النظام فقط");
      await db.update(s.platformCommissions).set({ status: "settled" }).where(eq(s.platformCommissions.id, b.commissionId));
      await audit(user.id, "commission.settled", "platform_commission", b.commissionId, {});
      return json({ ok: true });
    }

    return fail("إجراء إداري غير معروف", 400);
  } catch (e) {
    console.error("admin action failed", action, e);
    return fail((e as Error)?.message || "حدث خطأ", 500);
  }
}

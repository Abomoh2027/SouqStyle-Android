import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Ban, CheckCircle2, Globe2, RefreshCw, ShieldCheck, UserPlus, Users } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { postStoreTeamMember, postUpdateStoreTeamMember } from "../helpers/store-team-api";
import { getAdminTeamStores } from "../endpoints/admin/team-stores_GET.schema";
import styles from "./seller-team.module.css";

const permissionOptions = [
  ["products.create", "إضافة المنتجات", "Create products"], ["products.edit", "تعديل المنتجات", "Edit products"], ["products.delete", "حذف المنتجات", "Delete products"],
  ["offers.create", "إنشاء العروض", "Create offers"], ["offers.edit", "تعديل العروض", "Edit offers"], ["offers.delete", "حذف العروض", "Delete offers"],
  ["orders.view", "عرض طلبات المتجر", "View store orders"], ["orders.update", "تحديث حالات الطلبات", "Update order statuses"], ["reports.view", "عرض التقارير", "View reports"],
  ["team.manage", "إدارة فريق المتجر وتفويض صلاحيات محددة", "Manage the store team and delegate permissions"], ["shipping.manage", "ضبط رسوم توصيل المتجر", "Manage store delivery fees"],
] as const;
type TeamPermission = typeof permissionOptions[number][0];
type Member = { id: string; userId: number; roleKey: string; permissions: Record<string, boolean>; status: string; displayName: string; email: string };
const roleNames: Record<string, [string, string]> = {
  sales_manager: ["مدير المبيعات", "Sales manager"], sales_staff: ["موظف مبيعات", "Sales staff"],
  marketing_manager: ["مدير التسويق", "Marketing manager"], marketing_staff: ["موظف تسويق", "Marketing staff"],
};

export default function SellerTeamPage() {
  const { authState } = useAuth();
  const { setLanguage, en } = useAppLanguage();
  const user = authState.type === "authenticated" ? authState.user : null;
  const stores = authState.type === "authenticated" ? authState.user.storeAccess || [] : [];
  const teamStores = stores.filter((store) => store.isOwner || store.permissions.includes("*") || store.permissions.includes("team.manage"));
  const isPlatformAdmin = user?.role === "admin" || user?.accessRole === "system_admin" || user?.accessRole === "system_developer";
  const [adminStores, setAdminStores] = useState<Array<{ storeId: string; nameAr: string; nameEn: string; status: string }>>([]);
  const availableStores = isPlatformAdmin ? adminStores : teamStores;
  const [storeId, setStoreId] = useState(teamStores[0]?.storeId || "");
  const [store, setStore] = useState<any>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState<"sales_manager" | "sales_staff" | "marketing_manager" | "marketing_staff">("sales_staff");
  const [permissions, setPermissions] = useState<TeamPermission[]>(["offers.create", "offers.edit", "offers.delete"]);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [editRoleKey, setEditRoleKey] = useState<"sales_manager" | "sales_staff" | "marketing_manager" | "marketing_staff">("sales_staff");
  const [editPermissions, setEditPermissions] = useState<TeamPermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const permissionLabel = (key: string) => permissionOptions.find(([value]) => value === key)?.[en ? 2 : 1] || key;
  const statusLabel = (status: string) => status === "active" ? (en ? "Active" : "فعال") : status === "suspended" ? (en ? "Suspended" : "موقوف") : (en ? "Revoked" : "مسحوب");

  const refresh = async (id = storeId) => {
    if (!id) { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const response = await fetch(`/_api/seller/team?storeId=${encodeURIComponent(id)}`, { credentials: "include" });
      const payload = superjson.parse<{ store: any; members: Member[]; isOwner: boolean; canManageTeam?: boolean; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load the store team." : "تعذر تحميل فريق المتجر"));
      setStore(payload.store); setMembers(payload.members || []);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load the store team." : "تعذر تحميل فريق المتجر")); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (authState.type === "authenticated") {
      if (isPlatformAdmin) {
        let active = true;
        setLoading(true); setError("");
        getAdminTeamStores().then(({ stores: rows }) => {
          if (!active) return;
          setAdminStores(rows);
          const first = rows[0]?.storeId || "";
          setStoreId(first);
          if (first) void refresh(first); else setLoading(false);
        }).catch((e) => {
          if (!active) return;
          setError(e instanceof Error ? e.message : (en ? "Could not load stores." : "تعذر تحميل قائمة المتاجر"));
          setLoading(false);
        });
        return () => { active = false; };
      }
      const first = teamStores[0]?.storeId || "";
      setAdminStores([]); setStoreId(first);
      if (first) void refresh(first); else setLoading(false);
    } else if (authState.type === "unauthenticated") setLoading(false);
  }, [authState.type, user?.id, isPlatformAdmin]);

  const addMember = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await postStoreTeamMember({ storeId, email, roleKey, permissions });
      setNotice(en ? "Membership and permissions were granted. An account notification was sent." : "تم منح العضوية والصلاحيات وإرسال إشعار إلى الحساب.");
      setEmail(""); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not add this team member." : "تعذرت إضافة الموظف")); }
    finally { setBusy(false); }
  };

  const changeMember = async (member: Member, status: "active" | "suspended" | "revoked") => {
    setBusy(true); setError(""); setNotice("");
    try {
      await postUpdateStoreTeamMember({ memberId: member.id, status });
      setNotice(en ? "Membership status updated." : "تم تحديث حالة العضوية."); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not update membership." : "تعذر تحديث العضوية")); }
    finally { setBusy(false); }
  };

  const beginEditMember = (member: Member) => {
    setEditingMember(member);
    setEditRoleKey(member.roleKey as typeof editRoleKey);
    setEditPermissions(Object.entries(member.permissions || {}).filter(([, enabled]) => enabled).map(([key]) => key as TeamPermission));
  };

  const saveMemberEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingMember) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await postUpdateStoreTeamMember({ memberId: editingMember.id, roleKey: editRoleKey, permissions: editPermissions });
      setNotice(en ? "Role and permissions updated." : "تم تعديل الدور والأذونات بنجاح."); setEditingMember(null); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not update member permissions." : "تعذر تعديل أذونات الموظف")); }
    finally { setBusy(false); }
  };

  if (authState.type === "loading" || (loading && authState.type === "authenticated")) return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}>{en ? "Loading store team…" : "جارٍ تحميل فريق المتجر…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}><h1>{en ? "Sign in first" : "سجّل الدخول أولاً"}</h1><Link to="/login">{en ? "Sign in" : "تسجيل الدخول"}</Link></div></main>;
  if (!availableStores.length) return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}><h1>{isPlatformAdmin ? (en ? "No registered stores" : "لا توجد متاجر مسجلة") : (en ? "Team management is not enabled for your account" : "إدارة الفريق غير مفوضة لحسابك")}</h1><p>{isPlatformAdmin ? (en ? "Stores will appear after owners register and their applications are approved." : "ستظهر المتاجر هنا بعد تسجيل أصحابها واعتمادها.") : (en ? "The store owner can grant team-management access, limited to the permissions the manager already holds." : "يمكن لمالك المتجر منح مدير المبيعات أو التسويق صلاحية إدارة الفريق، مع قصر التفويض على الصلاحيات التي يملكها المدير نفسه.")}</p><Link to="/workspace">{en ? "Back to workspace" : "العودة لمساحة العمل"}</Link></div></main>;

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}>S. SOUQ STYLE <small>{en ? "Store team" : "إدارة فريق المتجر"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/workspace" className={styles.back}>{en ? <><ArrowLeft size={16}/> Workspace</> : <><ArrowRight size={16}/> مساحة العمل</>}</Link></div></header>
    <section className={styles.intro}><span>TEAM & ACCESS MANAGEMENT</span><h1>{en ? "Sales and marketing team" : "فريق المبيعات والتسويق"}</h1><p>{en ? "Create separate memberships for each store and assign precise roles and permissions. Staff cannot access other stores' data or orders." : "أنشئ عضويات مستقلة لكل متجر، وحدد الدور والأذونات بدقة. لا يستطيع الموظف رؤية بيانات أو طلبات متاجر أخرى."}</p></section>
    {availableStores.length > 1 && <div className={styles.storePicker}><label>{en ? "Choose store" : "اختر المتجر"}<select value={storeId} onChange={(e) => { setStoreId(e.target.value); refresh(e.target.value); }}>{availableStores.map((item) => <option key={item.storeId} value={item.storeId}>{en ? (item.nameEn || item.nameAr) : item.nameAr} · {item.status === "active" ? (en ? "Active" : "فعال") : item.status === "pending" ? (en ? "Pending approval" : "بانتظار الاعتماد") : item.status}</option>)}</select></label></div>}
    {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}>{notice}</div>}
    <section className={styles.panel}><div className={styles.panelTitle}><UserPlus/><div><h2>{en ? "Add a staff member or manager" : "إضافة موظف أو مدير"}</h2><p>{(en ? (store?.nameEn || store?.nameAr) : store?.nameAr) || (en ? "Store" : "المتجر")} · {en ? "The person must already have a Souq Style account." : "يجب أن يكون الموظف قد أنشأ حساباً في سوق ستايل أولاً."}</p></div></div>
      {store?.status !== "active" && <p className={styles.error}>{en ? "This store is not active. You can review the team, but cannot add members until the store is approved or reactivated." : "هذا المتجر غير نشط؛ يمكنك مراجعة الفريق، لكن لا يمكن إضافة أعضاء جدد حتى يتم اعتماد المتجر أو إعادة تفعيله."}</p>}
      <form className={styles.form} onSubmit={addMember}>
        <label>{en ? "Account email" : "البريد الإلكتروني للحساب"}<Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="employee@example.com"/></label>
        <label>{en ? "Job role" : "نوع الوظيفة"}<select value={roleKey} onChange={(e) => setRoleKey(e.target.value as typeof roleKey)}><option value="sales_manager">{en ? "Sales manager" : "مدير المبيعات"}</option><option value="sales_staff">{en ? "Sales staff" : "موظف مبيعات"}</option><option value="marketing_manager">{en ? "Marketing manager" : "مدير التسويق"}</option><option value="marketing_staff">{en ? "Marketing staff" : "موظف تسويق"}</option></select></label>
        <div className={styles.permissionBox}><h3><ShieldCheck size={16}/> {en ? "Permissions to grant this account" : "الأذونات التي تمنحها لهذا الحساب"}</h3><div className={styles.permissionGrid}>{permissionOptions.map(([key, labelAr, labelEn]) => <label key={key}><input type="checkbox" checked={permissions.includes(key)} onChange={(e) => setPermissions((current) => e.target.checked ? [...current, key] : current.filter((value) => value !== key))}/>{en ? labelEn : labelAr}</label>)}</div></div>
        <div className={styles.formActions}><Button type="submit" disabled={busy || !permissions.length || store?.status !== "active"}><UserPlus size={16}/> {busy ? (en ? "Saving…" : "جارٍ الحفظ…") : (en ? "Grant permissions" : "منح الصلاحيات")}</Button></div>
      </form>
    </section>
    <section className={styles.panel}><div className={styles.panelTitle}><Users/><div><h2>{en ? "Store members" : "أعضاء المتجر"}</h2><p>{members.length} {en ? "members registered in this store team" : "عضو مسجل ضمن فريق المتجر"}</p></div><Button variant="outline" size="sm" disabled={loading} onClick={() => refresh()}><RefreshCw size={15}/> {en ? "Refresh" : "تحديث"}</Button></div>
      {members.length ? members.map((member) => <article className={styles.member} key={member.id}><div className={styles.memberMain}><strong>{member.displayName}</strong><span>{member.email}</span><small>{roleNames[member.roleKey]?.[en ? 1 : 0] || member.roleKey}</small><div className={styles.memberPerms}>{Object.entries(member.permissions || {}).filter(([, enabled]) => enabled).map(([key]) => <span key={key}>{permissionLabel(key)}</span>)}</div>{editingMember?.id === member.id && <form className={styles.editPanel} onSubmit={saveMemberEdit}><label>{en ? "Job role" : "الدور الوظيفي"}<select value={editRoleKey} onChange={(e) => setEditRoleKey(e.target.value as typeof editRoleKey)}><option value="sales_manager">{en ? "Sales manager" : "مدير المبيعات"}</option><option value="sales_staff">{en ? "Sales staff" : "موظف مبيعات"}</option><option value="marketing_manager">{en ? "Marketing manager" : "مدير التسويق"}</option><option value="marketing_staff">{en ? "Marketing staff" : "موظف تسويق"}</option></select></label><div className={styles.permissionGrid}>{permissionOptions.map(([key, labelAr, labelEn]) => <label key={key}><input type="checkbox" checked={editPermissions.includes(key)} onChange={(e) => setEditPermissions((current) => e.target.checked ? [...current, key] : current.filter((value) => value !== key))}/>{en ? labelEn : labelAr}</label>)}</div><div className={styles.actions}><Button size="sm" type="submit" disabled={busy || !editPermissions.length}>{en ? "Save role and permissions" : "حفظ الدور والأذونات"}</Button><Button size="sm" variant="outline" type="button" onClick={() => setEditingMember(null)}>{en ? "Cancel" : "إلغاء"}</Button></div></form>}</div><div className={styles.memberStatus}><span className={member.status === "active" ? styles.active : styles.inactive}>{statusLabel(member.status)}</span><div className={styles.actions}><Button size="sm" variant="outline" onClick={() => beginEditMember(member)} disabled={busy}>{en ? "Edit permissions" : "تعديل الصلاحيات"}</Button>{member.status !== "active" && <Button size="sm" variant="outline" onClick={() => changeMember(member, "active")} disabled={busy}><CheckCircle2 size={14}/> {en ? "Activate" : "تفعيل"}</Button>}{member.status === "active" && <Button size="sm" variant="outline" onClick={() => changeMember(member, "suspended")} disabled={busy}><Ban size={14}/> {en ? "Suspend" : "إيقاف مؤقت"}</Button>}{member.status !== "revoked" && <Button size="sm" variant="outline" onClick={() => changeMember(member, "revoked")} disabled={busy}>{en ? "Revoke membership" : "سحب العضوية"}</Button>}</div></div></article>) : <div className={styles.emptyInline}>{en ? "No team members have been added yet." : "لم تتم إضافة أعضاء إلى الفريق حتى الآن."}</div>}
    </section>
    <footer className={styles.footer}>{en ? "Store owners may delegate team management, but delegated managers cannot grant permissions they do not hold themselves." : "يمكن للمالك تفويض إدارة الفريق، ولا يستطيع المدير المفوض منح أي صلاحية لا يمتلكها بنفسه."}</footer>
  </main>;
}
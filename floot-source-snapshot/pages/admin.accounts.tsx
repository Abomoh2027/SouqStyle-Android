import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe2, RefreshCw, Search, ShieldCheck, UserRound, UserX, Store, Users } from "lucide-react";
import superjson from "superjson";
import { AdminRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { Input } from "../components/Input";
import { Button } from "../components/Button";
import { postAccountStatus } from "../endpoints/admin/account-status_POST.schema";
import styles from "./admin-accounts.module.css";

type Account = {
  id: number; email: string; displayName: string; legacyRole: string; createdAt: Date | null;
  accessStatus: "active" | "suspended"; accessRole: string; accessReason: string | null;
  grants: Array<{ roleKey: string; status: string }>;
  stores: Array<{ id: string; nameAr: string; nameEn?: string | null; status: string }>;
  storeMemberships: Array<{ storeId: string; roleKey: string; status: string }>;
};

const roleLabels: Record<string, [string, string]> = {
  system_developer: ["مطوّر النظام", "System developer"], system_admin: ["مدير النظام", "System administrator"],
  seller: ["تاجر / صاحب متجر", "Seller / store owner"], sales_manager: ["مدير مبيعات", "Sales manager"],
  sales_staff: ["موظف مبيعات", "Sales staff"], marketing_manager: ["مدير تسويق", "Marketing manager"],
  marketing_staff: ["موظف تسويق", "Marketing staff"], customer: ["عميل", "Customer"], user: ["حساب مسجل", "Registered account"],
};

function AccountsContent() {
  const { setLanguage, en } = useAppLanguage();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [summary, setSummary] = useState<{ total: number; active: number; suspended: number; sellers: number }>({ total: 0, active: 0, suspended: 0, sellers: 0 });
  const [actorCanManageSystemAdmins, setActorCanManageSystemAdmins] = useState(false);

  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ q: appliedQuery, status: statusFilter });
      const response = await fetch(`/_api/admin/accounts?${params.toString()}`, { credentials: "include" });
      const payload = superjson.parse<{ accounts: Account[]; summary: typeof summary; actorCanManageSystemAdmins: boolean; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load user accounts." : "تعذر تحميل حسابات المستخدمين"));
      setAccounts(payload.accounts || []); setSummary(payload.summary || { total: 0, active: 0, suspended: 0, sellers: 0 });
      setActorCanManageSystemAdmins(Boolean(payload.actorCanManageSystemAdmins));
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load accounts." : "تعذر تحميل الحسابات")); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, [appliedQuery, statusFilter]);

  const changeStatus = async (account: Account) => {
    const next = account.accessStatus === "active" ? "suspended" : "active";
    setBusyId(account.id); setError(""); setNotice("");
    try {
      const result = await postAccountStatus({ userId: account.id, status: next, reason });
      setNotice(next === "suspended"
        ? (en ? `Account suspended and ${result.revokedSessions} active sessions revoked.` : `تم تعليق الحساب وإبطال ${result.revokedSessions} جلسة نشطة.`)
        : (en ? "Account reactivated. The user can sign in again." : "تمت إعادة تفعيل الحساب، ويمكنه تسجيل الدخول مجدداً."));
      setReason("");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not change account status." : "تعذر تغيير حالة الحساب")); }
    finally { setBusyId(null); }
  };

  const canManageAccount = (account: Account) =>
    account.accessRole !== "system_developer" &&
    (account.accessRole !== "system_admin" || actorCanManageSystemAdmins);
  const roleLabel = (key: string) => roleLabels[key]?.[en ? 1 : 0] || key;
  const grantState = (value: string) => value === "active" ? (en ? "Active" : "فعال") : value === "suspended" ? (en ? "Suspended" : "موقوف") : (en ? "Revoked" : "مسحوب");
  const storeStatus = (value: string) => value === "active" ? (en ? "Active" : "نشط") : value === "pending" ? (en ? "Pending approval" : "بانتظار الاعتماد") : value === "suspended" ? (en ? "Suspended" : "موقوف") : value;
  const number = (value: number) => value.toLocaleString(en ? "en-US" : "ar-YE");

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}><ShieldCheck size={19}/> {en ? "Souq Style" : "سوق ستايل"} <small>{en ? "User management" : "إدارة المستخدمين"}</small></Link><nav><Link to="/admin">{en ? "Admin dashboard" : "لوحة النظام"}</Link><Link to="/admin/access">{en ? "Privileged roles" : "الأدوار العليا"}</Link><Link to="/workspace">{en ? "Workspace" : "مساحة العمل"}</Link><button onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button></nav></header>
    <section className={styles.intro}><span>IDENTITY & ACCOUNT CONTROL</span><h1>{en ? "Users and account management" : "إدارة المستخدمين والحسابات"}</h1><p>{en ? "Review accounts, roles and store memberships. Suspend or restore access, revoke active sessions and record every decision in the audit log." : "مراجعة الحسابات والأدوار والارتباطات بالمتاجر، تعليق الوصول وإعادة تفعيله مع إبطال الجلسات وتسجيل كل قرار في سجل التدقيق."}</p></section>
    <section className={styles.kpis}>
      <article><UserRound/><b>{number(summary.total)}</b><span>{en ? "Registered accounts" : "الحسابات المسجلة"}</span></article>
      <article><ShieldCheck/><b>{number(summary.active)}</b><span>{en ? "Active accounts" : "الحسابات النشطة"}</span></article>
      <article><UserX/><b>{number(summary.suspended)}</b><span>{en ? "Suspended accounts" : "الحسابات المعلقة"}</span></article>
      <article><Store/><b>{number(summary.sellers)}</b><span>{en ? "Seller accounts" : "حسابات التجار"}</span></article>
    </section>
    <section className={styles.panel}>
      <div className={styles.panelHeader}><div><h2>{en ? "User registry" : "سجل المستخدمين"}</h2><p>{en ? "Up to 300 matching accounts. Passwords and secret tokens are never shown in this panel." : "حتى 300 حساب مطابق؛ كلمات المرور والرموز السرية لا تظهر في لوحة الإدارة."}</p></div><Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw size={15}/> {en ? "Refresh" : "تحديث"}</Button></div>
      <form className={styles.filters} onSubmit={(event) => { event.preventDefault(); setAppliedQuery(query.trim()); }}>
        <label className={styles.search}><Search size={16}/><Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={en ? "Search name, email or account number" : "ابحث بالاسم أو البريد أو رقم الحساب"}/></label>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="all">{en ? "All statuses" : "جميع الحالات"}</option><option value="active">{en ? "Active" : "نشط"}</option><option value="suspended">{en ? "Suspended" : "معلق"}</option></select>
        <Button type="submit" size="sm">{en ? "Search" : "بحث"}</Button>
      </form>
      <label className={styles.reason}>{en ? "Reason for action (optional)" : "سبب الإجراء (اختياري)"}<Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder={en ? "Saved in the audit log and account history" : "يُحفظ في سجل التدقيق ويظهر في سجل الحساب"}/></label>
      {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}>{notice}</div>}
      {loading ? <div className={styles.empty}>{en ? "Loading accounts…" : "جارٍ تحميل الحسابات…"}</div> : accounts.length ? <div className={styles.list}>{accounts.map((account) => <article className={styles.account} key={account.id}>
        <div className={styles.accountHead}>
          <div className={styles.avatar}>{account.displayName.slice(0, 1)}</div>
          <div className={styles.identity}><h3>{account.displayName}</h3><span>{account.email}</span><small>{en ? "Account #" : "رقم الحساب #"}{account.id} · {account.createdAt ? new Date(account.createdAt).toLocaleDateString(en ? "en-CA" : "ar-YE") : (en ? "Date unavailable" : "تاريخ غير متاح")}</small></div>
          <span className={styles.status} data-state={account.accessStatus}>{account.accessStatus === "active" ? (en ? "Active" : "نشط") : (en ? "Suspended" : "معلق")}</span>
        </div>
        <div className={styles.accountMeta}>
          <span><b>{en ? "Effective role" : "الدور الظاهر"}</b>{roleLabel(account.accessRole)}</span>
          <span><b>{en ? "Compatible base role" : "الدور الأساسي المتوافق"}</b>{roleLabel(account.legacyRole)}</span>
          <span><b>{en ? "Owned stores" : "المتاجر المملوكة"}</b>{account.stores.length}</span>
          <span><b>{en ? "Team memberships" : "عضويات الفرق"}</b>{account.storeMemberships.length}</span>
        </div>
        {!!account.grants.length && <div className={styles.tags}>{account.grants.map((grant) => <span key={grant.roleKey}>{roleLabel(grant.roleKey)} · {grantState(grant.status)}</span>)}</div>}
        {!!account.stores.length && <div className={styles.stores}><b><Store size={13}/> {en ? "Stores" : "المتاجر"}</b>{account.stores.map((store) => <span key={store.id}>{en ? (store.nameEn || store.nameAr || store.id) : (store.nameAr || store.nameEn || store.id)} · {storeStatus(store.status)}</span>)}</div>}
        {!!account.storeMemberships.length && <div className={styles.stores}><b><Users size={13}/> {en ? "Team memberships" : "عضويات الفرق"}</b>{account.storeMemberships.map((member, index) => <span key={member.storeId + index}>{roleLabel(member.roleKey)} · {grantState(member.status)}</span>)}</div>}
        {account.accessReason && <p className={styles.reasonLine}>{en ? "Last recorded reason: " : "آخر سبب مسجل: "}{account.accessReason}</p>}
        <div className={styles.actions}>
          {canManageAccount(account) ? <Button size="sm" variant={account.accessStatus === "active" ? "outline" : "primary"} disabled={busyId === account.id} onClick={() => changeStatus(account)}>
            {busyId === account.id ? (en ? "Processing…" : "جارٍ التنفيذ…") : account.accessStatus === "active" ? (en ? "Suspend account and revoke sessions" : "تعليق الحساب وإبطال جلساته") : (en ? "Reactivate account" : "إعادة تفعيل الحساب")}
          </Button> : <span className={styles.protected}>{en ? "Protected by privileged system access" : "حساب محمي بصلاحيات النظام العليا"}</span>}
        </div>
      </article>)}</div> : <div className={styles.empty}>{en ? "No matching accounts." : "لا توجد حسابات مطابقة."}</div>}
    </section>
    <p className={styles.policy}>{en ? "The system developer account is protected from suspension. System administrators cannot suspend another administrator; that requires developer access. Suspending an account does not delete its data, orders or stores." : "حساب مطوّر النظام محمي من التعليق. ولا يستطيع مدير النظام تعليق حساب مدير آخر؛ يتطلب ذلك صلاحية مطوّر النظام. إيقاف الحساب لا يحذف بياناته أو طلباته أو متاجره."}</p>
    <footer className={styles.footer}>SOUQ STYLE · {en ? "Account governance and audit log" : "حوكمة الحسابات وسجل التدقيق"}</footer>
  </main>;
}

export default function AdminAccountsPage() { return <AdminRoute><AccountsContent/></AdminRoute>; }

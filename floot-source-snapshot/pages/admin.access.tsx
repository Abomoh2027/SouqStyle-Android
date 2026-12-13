import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe2, RefreshCw, ShieldCheck, UserPlus } from "lucide-react";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { DeveloperRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { postSetSystemRole } from "../endpoints/admin/set-role_POST.schema";
import styles from "./admin-access.module.css";
import superjson from "superjson";

type Account = { id: number; email: string; displayName: string; legacyRole: string; createdAt: Date | null; grants: Array<{ roleKey: string; status: string }> };
type AuditLog = { id: string; actorId: number | null; targetUserId: number | null; storeId: string | null; roleKey: string | null; action: string; createdAt: Date };

function AccessControlPage() {
  const { setLanguage, en } = useAppLanguage();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [email, setEmail] = useState("");
  const [roleKey, setRoleKey] = useState<"system_admin" | "customer">("system_admin");
  const [status, setStatus] = useState<"active" | "suspended" | "revoked">("active");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/_api/admin/access-users", { credentials: "include" });
      const payload = superjson.parse<{ users: Account[]; auditLogs: AuditLog[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load accounts." : "تعذر تحميل الحسابات"));
      setAccounts(payload.users || []);
      setAuditLogs(payload.auditLogs || []);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load accounts." : "تعذر تحميل الحسابات")); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await postSetSystemRole({ email, roleKey, status });
      setNotice(en ? "Role updated and recorded in the audit log." : "تم تحديث الدور وتسجيل العملية في سجل التدقيق.");
      setEmail(""); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not update the role." : "تعذر تحديث الدور")); }
    finally { setBusy(false); }
  };

  const roleLabel = (role: string) => ({
    system_developer: en ? "System developer" : "مطوّر النظام",
    system_admin: en ? "System administrator" : "مدير النظام",
    customer: en ? "Customer" : "عميل",
  }[role] || role);
  const stateLabel = (value: string) => value === "active" ? (en ? "Active" : "فعال") : value === "suspended" ? (en ? "Suspended" : "موقوف") : (en ? "Revoked" : "مسحوب");

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}>S. SOUQ STYLE <small>{en ? "Role management" : "إدارة الأدوار"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/admin" className={styles.back}>{en ? <><ArrowLeft size={16}/> Admin dashboard</> : <><ArrowRight size={16}/> لوحة النظام</>}</Link></div></header>
    <section className={styles.intro}><span>DEVELOPER CONTROL</span><h1>{en ? "Privileged roles and access" : "إدارة الأدوار والصلاحيات العليا"}</h1><p>{en ? "Grant or suspend system administrators and review assigned roles. System administrators cannot grant the developer role or modify the developer account from this screen." : "منح مديري النظام وإيقافهم ومراجعة الأدوار المسندة إلى الحسابات. لا يمكن لأي مدير نظام منح دور المطوّر أو تعديل حساب المطوّر من هذه الشاشة."}</p></section>
    {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}>{notice}</div>}
    <section className={styles.panel}><div className={styles.panelTitle}><UserPlus/><div><h2>{en ? "Grant a role to an account" : "منح دور لحساب"}</h2><p>{en ? "The account must already be registered with the same email address." : "يجب أن يكون الحساب مسجلاً مسبقاً بالبريد الإلكتروني نفسه."}</p></div></div>
      <form className={styles.form} onSubmit={save}><label>{en ? "Email address" : "البريد الإلكتروني"}<Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="user@example.com"/></label>
        <label>{en ? "Role" : "الدور"}<select value={roleKey} onChange={(e) => setRoleKey(e.target.value as typeof roleKey)}><option value="system_admin">{en ? "System administrator" : "مدير النظام"}</option><option value="customer">{en ? "Customer" : "عميل"}</option></select></label>
        <label>{en ? "Status" : "الحالة"}<select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="active">{en ? "Activate" : "تفعيل"}</option><option value="suspended">{en ? "Suspend temporarily" : "إيقاف مؤقت"}</option><option value="revoked">{en ? "Revoke access" : "سحب الصلاحية"}</option></select></label>
        <Button type="submit" disabled={busy}>{busy ? (en ? "Saving…" : "جارٍ الحفظ…") : (en ? "Save access" : "حفظ الصلاحيات")}</Button>
      </form>
    </section>
    <section className={styles.panel}><div className={styles.panelTitle}><ShieldCheck/><div><h2>{en ? "System accounts" : "حسابات النظام"}</h2><p>{en ? "Review assigned roles and statuses. Password data is never displayed." : "عرض الأدوار المسجلة وحالتها؛ بيانات كلمات المرور لا تُعرض مطلقاً."}</p></div><Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw size={15}/> {en ? "Refresh" : "تحديث"}</Button></div>
      {loading ? <div className={styles.empty}>{en ? "Loading accounts…" : "جارٍ تحميل الحسابات…"}</div> : accounts.map((account) => <article className={styles.account} key={account.id}><div><strong>{account.displayName}</strong><span>{account.email}</span><small>{en ? "Previous base role: " : "الدور الأساسي القديم: "}{account.legacyRole}</small></div><div className={styles.tags}>{account.grants.length ? account.grants.map((grant) => <span key={grant.roleKey + grant.status}>{roleLabel(grant.roleKey)} · {stateLabel(grant.status)}</span>) : <span>{en ? "Default customer" : "عميل افتراضي"}</span>}</div></article>)}
    </section>
    <section className={styles.panel}><div className={styles.panelTitle}><ShieldCheck/><div><h2>{en ? "Access audit log" : "سجل تدقيق الصلاحيات"}</h2><p>{en ? "The latest 100 role and membership changes, with actor and target identifiers." : "آخر 100 تغيير على الأدوار والعضويات، مع معرّف المنفذ والمستخدم المستهدف."}</p></div></div>
      {auditLogs.length ? auditLogs.map((log) => <article className={styles.audit} key={log.id}><div><strong>{log.action}</strong><span>{log.roleKey ? roleLabel(log.roleKey) : (en ? "Store membership change" : "تغيير عضوية متجر")}</span><small>{new Date(log.createdAt).toLocaleString(en ? "en-CA" : "ar-YE")}</small></div><div><span>{en ? "Actor: " : "المنفّذ: "}{log.actorId ?? (en ? "System" : "النظام")}</span><span>{en ? "Target: " : "المستهدف: "}{log.targetUserId ?? "—"}</span>{log.storeId && <small>{en ? "Store: " : "المتجر: "}{log.storeId}</small>}</div></article>) : <div className={styles.empty}>{en ? "No audit events have been recorded yet." : "لا توجد عمليات مسجلة حتى الآن."}</div>}
    </section>
    <footer className={styles.footer}>{en ? "Every change is preserved in the privileged-access audit log." : "سجل كل تغيير محفوظ في سجل تدقيق الصلاحيات."}</footer>
  </main>;
}

export default function AdminAccessPage() { return <DeveloperRoute><AccessControlPage/></DeveloperRoute>; }
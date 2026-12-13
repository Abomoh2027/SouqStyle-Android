import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe2, RefreshCw, ShieldCheck, UserCheck } from "lucide-react";
import superjson from "superjson";
import { AdminRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { postGrantCustomerRole } from "../endpoints/admin/grant-customer_POST.schema";
import styles from "./admin-customers.module.css";

type Customer = { id: number; email: string; displayName: string; createdAt: Date | null; status: string; grantedAt: Date | null };

function CustomerAccessContent() {
  const { setLanguage, en } = useAppLanguage();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/_api/admin/customers", { credentials: "include" });
      const payload = superjson.parse<{ customers: Customer[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load customers." : "تعذر تحميل العملاء"));
      setCustomers(payload.customers || []);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load customers." : "تعذر تحميل العملاء")); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);

  const grant = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await postGrantCustomerRole({ email });
      setNotice(en ? "Customer access was granted and recorded in the audit log." : "تم منح دور العميل وتسجيل العملية في سجل التدقيق.");
      setEmail(""); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not grant customer access." : "تعذر منح دور العميل")); }
    finally { setBusy(false); }
  };

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}>S. SOUQ STYLE <small>{en ? "Customer access" : "صلاحيات العملاء"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/admin" className={styles.back}>{en ? <><ArrowLeft size={16}/> Admin dashboard</> : <><ArrowRight size={16}/> لوحة النظام</>}</Link></div></header>
    <section className={styles.intro}><span>CUSTOMER ACCESS</span><h1>{en ? "Customer access management" : "إدارة صلاحيات العملاء"}</h1><p>{en ? "Grant the customer role to registered accounts that are not linked to a store or store team. This enables personal features such as orders, saved items and notifications without granting administrative permissions." : "يمنح مدير النظام دور العميل للحسابات المسجلة غير المرتبطة بمتجر أو فريق متجر. يتيح هذا الدور المزايا الشخصية مثل الطلبات والمفضلة والإشعارات، ولا يمنح أي صلاحيات إدارية."}</p></section>
    {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}>{notice}</div>}
    <section className={styles.panel}><div className={styles.panelTitle}><UserCheck/><div><h2>{en ? "Grant customer access" : "منح صلاحية العميل"}</h2><p>{en ? "Enter the email address of an account that is already registered." : "أدخل البريد الإلكتروني لحساب مسجل مسبقاً."}</p></div></div><form className={styles.form} onSubmit={grant}><label>{en ? "Email address" : "البريد الإلكتروني"}<Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="customer@example.com"/></label><Button type="submit" disabled={busy}>{busy ? (en ? "Saving…" : "جارٍ الحفظ…") : (en ? "Grant customer role" : "منح دور العميل")}</Button></form></section>
    <section className={styles.panel}><div className={styles.panelTitle}><ShieldCheck/><div><h2>{en ? "Eligible accounts" : "الحسابات المؤهلة"}</h2><p>{en ? "Basic, non-administrative accounts that are not linked to a store or team membership." : "الحسابات الأساسية غير الإدارية وغير المرتبطة بمتجر أو عضوية فريق."}</p></div><Button variant="outline" size="sm" disabled={loading} onClick={refresh}><RefreshCw size={15}/> {en ? "Refresh" : "تحديث"}</Button></div>
      {loading ? <div className={styles.empty}>{en ? "Loading accounts…" : "جارٍ تحميل الحسابات…"}</div> : customers.map((customer) => <article className={styles.account} key={customer.id}><div><strong>{customer.displayName}</strong><span>{customer.email}</span><small>{en ? "Registered: " : "تاريخ التسجيل: "}{customer.createdAt ? new Date(customer.createdAt).toLocaleDateString(en ? "en-CA" : "ar-YE") : "—"}</small></div><span className={customer.status === "active" ? styles.active : styles.pending}>{customer.status === "active" ? (en ? "Customer access enabled" : "صلاحية عميل مفعّلة") : (en ? "Access not granted yet" : "لم تُمنح الصلاحية بعد")}</span></article>)}
      {!loading && customers.length === 0 && <div className={styles.empty}>{en ? "No eligible accounts right now." : "لا توجد حسابات مؤهلة حالياً."}</div>}
    </section><footer className={styles.footer}>{en ? "Every customer-role grant is recorded in the system audit log." : "كل منح لدور العميل يسجل في سجل تدقيق النظام."}</footer>
  </main>;
}
export default function AdminCustomersPage() { return <AdminRoute><CustomerAccessContent/></AdminRoute>; }

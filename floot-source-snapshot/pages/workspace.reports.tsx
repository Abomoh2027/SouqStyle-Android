import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BarChart3, Globe2, Package, ShoppingBag, Tag, Wallet } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./workspace-reports.module.css";

type Report = { storeId: string; storeName: string; orderCount: number; paidOrderCount: number; salesAmount: string; pendingOrders: number; shippedOrders: number; deliveredOrders: number; productCount: number; activeProducts: number; offerCount: number; activeOffers: number };

export default function WorkspaceReportsPage() {
  const { authState } = useAuth();
  const { setLanguage, en } = useAppLanguage();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (authState.type !== "authenticated") { setLoading(false); return; }
    let active = true;
    fetch("/_api/workspace/reports", { credentials: "include" }).then(async (response) => {
      const payload = superjson.parse<{ reports: Report[]; error?: string; partial?: boolean }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "You do not have permission to view these reports." : "لا تملك صلاحية عرض التقارير"));
      if (active) setReports(payload.reports || []);
    }).catch((e) => { if (active) setError(e instanceof Error ? e.message : (en ? "Could not load reports." : "تعذر تحميل التقارير")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authState.type]);
  const totals = reports.reduce((acc, report) => ({ orders: acc.orders + report.orderCount, paid: acc.paid + report.paidOrderCount, sales: acc.sales + Number(report.salesAmount), products: acc.products + report.productCount, offers: acc.offers + report.activeOffers }), { orders: 0, paid: 0, sales: 0, products: 0, offers: 0 });
  const number = (value: number) => value.toLocaleString(en ? "en-US" : "ar-YE");
  if (authState.type === "loading") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}>{en ? "Loading…" : "جارٍ التحميل…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}><Link to="/login">{en ? "Sign in first" : "سجّل الدخول أولاً"}</Link></div></main>;
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}>S. SOUQ STYLE <small>{en ? "Reports" : "التقارير"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/workspace" className={styles.back}>{en ? <><ArrowLeft size={16}/> Workspace</> : <><ArrowRight size={16}/> مساحة العمل</>}</Link></div></header>
    <section className={styles.intro}><span>BUSINESS INSIGHTS</span><h1>{en ? "Sales and store performance" : "تقارير المبيعات وأداء المتجر"}</h1><p>{en ? "A summary of orders, payments, products and offers across stores where your account has reporting access." : "ملخص للطلبات والمدفوعات والمنتجات والعروض في المتاجر التي تملك صلاحية الاطلاع على تقاريرها."}</p></section>
    {error && <div className={styles.error}>{error}</div>}
    {loading ? <div className={styles.empty}>{en ? "Preparing reports…" : "جارٍ إعداد التقارير…"}</div> : reports.length ? <>
      <section className={styles.stats}><div><ShoppingBag/><b>{number(totals.orders)}</b><span>{en ? "Total orders" : "إجمالي الطلبات"}</span></div><div><Wallet/><b>{number(totals.sales)} {en ? "YER" : "ر.ي"}</b><span>{en ? "Paid order sales" : "مبيعات الطلبات المدفوعة"}</span></div><div><Package/><b>{number(totals.products)}</b><span>{en ? "Products" : "المنتجات"}</span></div><div><Tag/><b>{number(totals.offers)}</b><span>{en ? "Active offers" : "العروض النشطة"}</span></div></section>
      <section className={styles.panel}><div className={styles.panelTitle}><BarChart3/><div><h2>{en ? "Store performance" : "أداء كل متجر"}</h2><p>{en ? "Sales are calculated from store shares in orders whose payments have been verified." : "تُحسب قيمة المبيعات من حصص المتاجر في الطلبات التي تم تأكيد دفعها."}</p></div></div>{reports.map((report) => <article className={styles.report} key={report.storeId}><div className={styles.reportHeading}><h3>{report.storeName}</h3><strong>{Number(report.salesAmount).toLocaleString(en ? "en-US" : "ar-YE")} {en ? "YER" : "ريال يمني"}</strong></div><div className={styles.metrics}><span>{en ? "Orders" : "الطلبات"}: <b>{report.orderCount}</b></span><span>{en ? "Paid" : "مدفوعة"}: <b>{report.paidOrderCount}</b></span><span>{en ? "In progress" : "قيد التنفيذ"}: <b>{report.pendingOrders}</b></span><span>{en ? "Shipped" : "مشحونة"}: <b>{report.shippedOrders}</b></span><span>{en ? "Completed" : "مكتملة"}: <b>{report.deliveredOrders}</b></span><span>{en ? "Active products" : "المنتجات النشطة"}: <b>{report.activeProducts}/{report.productCount}</b></span><span>{en ? "Active offers" : "العروض النشطة"}: <b>{report.activeOffers}/{report.offerCount}</b></span></div></article>)}</section>
    </> : <div className={styles.empty}><BarChart3 size={30}/><h2>{en ? "No reports available" : "لا توجد تقارير متاحة"}</h2><p>{en ? "The store owner must grant you the View reports permission to access performance data." : "يجب أن يمنحك صاحب المتجر إذن «عرض التقارير» حتى تتمكن من الوصول إلى بيانات الأداء."}</p><Link to="/workspace">{en ? "Back to workspace" : "العودة لمساحة العمل"}</Link></div>}
    <footer className={styles.footer}>{en ? "Reports are limited to stores where your account has reporting permission." : "التقارير محصورة في المتاجر التي لديك إذن التقارير بها."}</footer>
  </main>;
}

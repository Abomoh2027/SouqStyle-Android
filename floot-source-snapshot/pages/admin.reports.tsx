import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BarChart3, Download, Globe2, Printer, RefreshCw, ShieldCheck, TrendingUp } from "lucide-react";
import superjson from "superjson";
import { AdminRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./admin-reports.module.css";

type ReportData = {
  period: { from: string; to: string };
  summary: { orders: number; paidOrders: number; cancelledOrders: number; unpaidOrders: number; newProducts: number; totalStores: number; activeStores: number; products: number; activeProducts: number; inventoryUnits: number; lowStockVariants: number; outOfStockVariants: number; offers: number; activeOffers: number; coupons: number; activeCoupons: number; couponRedemptions: number };
  orderStatuses: Record<string, number>;
  paymentStatuses: Record<string, number>;
  commissionAccounting: { trialPeriodMonths: number; basis: string; missingRegistrationDateLines: number; missingRegistrationDatePolicy: string };
  currencyTotals: Array<{ currency: string; sales: string; commissionableSales: string; commissionEstimate: string; paidOrders: number }>;
  dailySales: Array<{ date: string; currency: string; sales: string }>;
  topStores: Array<{ storeId: string; storeName: string; currency: string; sales: string; commissionableSales: string; trialExcludedSales: string; salesMissingRegistrationDate: string; commissionRate: number; commissionEstimate: string; paidOrders: number }>;
  partial: boolean; generatedAt: Date;
};

function ReportsContent() {
  const { setLanguage, en } = useAppLanguage();
  const today = new Date();
  const isoDay = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(isoDay(new Date(today.getTime() - 29 * 86400000)));
  const [to, setTo] = useState(isoDay(today));
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/_api/admin/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { credentials: "include" });
      const payload = superjson.parse<ReportData & { error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not prepare the report." : "تعذر إعداد التقرير"));
      setReport(payload);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load the report." : "تعذر تحميل التقرير")); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const primaryCurrency = report?.currencyTotals.find((item) => item.currency === "YER")?.currency || report?.currencyTotals[0]?.currency || "YER";
  const chartRows = useMemo(() => !report ? [] : report.dailySales.filter((item) => item.currency === primaryCurrency), [report, primaryCurrency]);
  const maxSales = Math.max(1, ...chartRows.map((item) => Number(item.sales)));
  const number = (value: number) => value.toLocaleString(en ? "en-US" : "ar-YE");
  const money = (value: string) => Number(value).toLocaleString(en ? "en-US" : "ar-YE");

  const exportCsv = () => {
    if (!report) return;
    const escape = (value: string | number) => '"' + String(value).replace(/"/g, '""') + '"';
    const rows = [
      [en ? "Date" : "التاريخ", en ? "Currency" : "العملة", en ? "Paid sales" : "المبيعات المدفوعة"].map(escape).join(","),
      ...report.dailySales.map((item) => [item.date, item.currency, item.sales].map(escape).join(",")),
      "",
      [en ? "Store" : "المتجر", en ? "Currency" : "العملة", en ? "Sales" : "المبيعات", en ? "Commissionable sales after trial" : "المبيعات الخاضعة بعد التجربة", en ? "Commission rate %" : "نسبة العمولة %", en ? "Estimated commission" : "عمولة تقديرية", en ? "Paid orders" : "الطلبات المدفوعة"].map(escape).join(","),
      ...report.topStores.map((item) => [item.storeName, item.currency, item.sales, item.commissionableSales, item.commissionRate, item.commissionEstimate, item.paidOrders].map(escape).join(",")),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + rows], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `souq-style-report-${report.period.from}-to-${report.period.to}.csv`; link.click(); URL.revokeObjectURL(url);
  };

  const summary = report?.summary;
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/admin" className={styles.brand}><ShieldCheck size={19}/> {en ? "Souq Style" : "سوق ستايل"} <small>{en ? "Executive reports" : "تقارير مدير المنصة"}</small></Link><nav><Link to="/admin/management">{en ? "Stores and products" : "إدارة المتاجر والمنتجات"}</Link><Link to="/workspace">{en ? "Workspace" : "مساحة العمل"}</Link><Link to="/">{en ? "Store" : "المتجر"}</Link><button onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button></nav></header>
    <section className={styles.intro}><span>EXECUTIVE ANALYTICS</span><h1>{en ? "Marketplace reports and performance" : "تقارير المنصة وأداؤها"}</h1><p>{en ? "A filterable and exportable operational and financial summary. Sales remain separated by currency so unlike currencies are never combined into a misleading total." : "ملخص تشغيلي ومالي قابل للتصفية والتصدير، مع فصل المبيعات الفعلية حسب العملة وعدم جمع العملات المختلفة في إجمالي مضلل."}</p></section>
    <section className={styles.controls}>
      <label>{en ? "From date" : "من تاريخ"} <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)}/></label>
      <label>{en ? "To date" : "إلى تاريخ"} <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)}/></label>
      <button onClick={load} disabled={loading}><RefreshCw size={15}/> {en ? "Apply period" : "تطبيق الفترة"}</button>
      <button className={styles.secondaryButton} onClick={exportCsv} disabled={!report}><Download size={15}/> {en ? "Export CSV" : "تصدير CSV"}</button>
      <button className={styles.secondaryButton} onClick={() => window.print()} disabled={!report}><Printer size={15}/> {en ? "Print / PDF" : "طباعة / PDF"}</button>
    </section>
    {error && <div className={styles.error}>{error}</div>}
    {loading ? <div className={styles.empty}>{en ? "Collecting data for the selected period…" : "جارٍ تجميع بيانات الفترة المحددة…"}</div> : report && summary ? <>
      {report.partial && <div className={styles.warning}>{en ? "The 10,000-row read limit was reached. Results may be partial; narrow the date range for a more accurate report." : "تم بلوغ حد القراءة البالغ 10,000 صف. قد تكون هذه النتائج جزئية؛ ضيّق الفترة الزمنية للحصول على تقرير أدق."}</div>}
      {report.commissionAccounting?.missingRegistrationDateLines > 0 && <div className={styles.warning}>{en ? `${report.commissionAccounting.missingRegistrationDateLines} sales lines were excluded from the commission estimate because the store owner's account registration date is missing. No unverified commission was charged.` : `استُبعدت ${report.commissionAccounting.missingRegistrationDateLines} بنود مبيعات من تقدير العمولة لعدم توفر تاريخ تسجيل حساب مالك المتجر. لم تُحتسب عليها عمولة غير مؤكدة.`}</div>}
      <div className={styles.period}>{en ? "Period: " : "الفترة: "}{report.period.from} — {report.period.to} · {en ? "Updated: " : "آخر تحديث: "}{new Date(report.generatedAt).toLocaleString(en ? "en-CA" : "ar-YE")}</div>
      <section className={styles.kpis}>
        <article><span>{en ? "Total orders" : "إجمالي الطلبات"}</span><b>{number(summary.orders)}</b><small>{summary.paidOrders} {en ? "paid" : "مدفوع"} · {summary.unpaidOrders} {en ? "unpaid" : "غير مدفوع"}</small></article>
        <article><span>{en ? "Active stores" : "المتاجر النشطة"}</span><b>{summary.activeStores}/{summary.totalStores}</b><small>{en ? "Registered stores" : "عدد المتاجر المسجلة"}</small></article>
        <article><span>{en ? "Active products" : "المنتجات النشطة"}</span><b>{summary.activeProducts}/{summary.products}</b><small>{summary.newProducts} {en ? "new in period" : "منتج جديد في الفترة"}</small></article>
        <article><span>{en ? "Marketplace inventory" : "مخزون جميع المتاجر"}</span><b>{number(summary.inventoryUnits)}</b><small>{summary.lowStockVariants} {en ? "low" : "منخفض"} · {summary.outOfStockVariants} {en ? "out of stock" : "نافد"}</small></article>
        <article><span>{en ? "Active offers" : "العروض النشطة"}</span><b>{summary.activeOffers}/{summary.offers}</b><small>{en ? "Active coupons: " : "كوبونات فعالة: "}{summary.activeCoupons}/{summary.coupons}</small></article>
        <article><span>{en ? "Period cancellations" : "إلغاءات الفترة"}</span><b>{summary.cancelledOrders}</b><small>{en ? "Orders cancelled by status" : "الطلبات الملغاة حسب الحالة"}</small></article>
      </section>
      <section className={styles.panel}>
        <div className={styles.panelTitle}><TrendingUp size={19}/><div><h2>{en ? "Paid sales by currency" : "المبيعات المدفوعة حسب العملة"}</h2><p>{en ? "Cancelled orders are excluded. Commission starts one calendar month after the store owner's registration date, using the store's commission rate." : "تُستبعد الطلبات الملغاة، وتبدأ العمولة بعد شهر تقويمي من تسجيل حساب مالك المتجر، وفق نسبة المتجر."}</p></div></div>
        <div className={styles.currencyGrid}>{report.currencyTotals.length ? report.currencyTotals.map((item) => <article key={item.currency}><span>{item.currency}</span><b>{money(item.sales)}</b><small>{item.paidOrders} {en ? "paid orders" : "طلب مدفوع"}</small><div>{en ? "Commissionable after trial: " : "المبيعات الخاضعة بعد التجربة: "}{money(item.commissionableSales)} {item.currency}</div><div>{en ? "Estimated platform fee: " : "عمولة المنصة التقديرية: "}{money(item.commissionEstimate)} {item.currency}</div></article>) : <div className={styles.emptyInline}>{en ? "No paid sales were recorded in this period." : "لا توجد مبيعات مدفوعة مسجلة في الفترة."}</div>}</div>
        <div className={styles.chartHeader}><h3>{en ? `Daily sales trend — ${primaryCurrency}` : `اتجاه المبيعات اليومية — ${primaryCurrency}`}</h3><span>{en ? "Days with paid sales" : "يعرض الأيام التي سُجلت فيها مبيعات مدفوعة"}</span></div>
        {chartRows.length ? <div className={styles.chart}>{chartRows.map((item) => <div className={styles.barColumn} key={item.date} title={item.date + ": " + item.sales}><div className={styles.barValue}>{money(item.sales)}</div><div className={styles.barTrack}><i style={{ height: Math.max(3, Number(item.sales) / maxSales * 100) + "%" }}/></div><small>{item.date.slice(5)}</small></div>)}</div> : <div className={styles.emptyInline}>{en ? "No sales points for this period." : "لا توجد نقاط مبيعات للفترة."}</div>}
      </section>
      <section className={styles.lowerGrid}>
        <div className={styles.panel}><div className={styles.panelTitle}><BarChart3 size={19}/><div><h2>{en ? "Top stores by sales" : "أداء المتاجر الأعلى مبيعاً"}</h2><p>{en ? "Ranked by paid sales, separately for each currency." : "الترتيب حسب المبيعات المدفوعة لكل عملة."}</p></div></div>
          {report.topStores.length ? <div className={styles.storeRows}>{report.topStores.map((store) => <article key={store.storeId + store.currency}><div><b>{store.storeName}</b><small>{store.paidOrders} {en ? "paid orders" : "طلب مدفوع"} · {store.currency}</small></div><div><strong>{money(store.sales)}</strong><small>{en ? "After trial: " : "الخاضع بعد التجربة: "}{money(store.commissionableSales)} · {en ? "Rate: " : "النسبة: "}{store.commissionRate}% · {en ? "Estimated fee: " : "العمولة التقديرية: "}{money(store.commissionEstimate)}</small></div></article>)}</div> : <div className={styles.emptyInline}>{en ? "No store sales were recorded in this period." : "لا توجد مبيعات للمتاجر في هذه الفترة."}</div>}
        </div>
        <div className={styles.panel}><div className={styles.panelTitle}><BarChart3 size={19}/><div><h2>{en ? "Order and payment statuses" : "حالات الطلبات والمدفوعات"}</h2><p>{en ? "Orders grouped by the statuses recorded in the database." : "توزيع الطلبات وفق الحالة المسجلة في قاعدة البيانات."}</p></div></div>
          <div className={styles.statusList}><h3>{en ? "Order status" : "حالة الطلب"}</h3>{Object.entries(report.orderStatuses).map(([name, count]) => <div key={name}><span>{name}</span><b>{count}</b></div>)}<h3>{en ? "Payment status" : "حالة الدفع"}</h3>{Object.entries(report.paymentStatuses).map(([name, count]) => <div key={name}><span>{name}</span><b>{count}</b></div>)}</div>
        </div>
      </section>
      <p className={styles.disclaimer}>{en ? "Accounting note: estimated commission uses each store's rate on paid, non-cancelled product lines after one calendar month from the store owner's registration date, excluding delivery fees. These figures do not prove collection, are not a substitute for an approved accounting ledger, and do not combine different currencies." : "ملاحظة محاسبية: العمولة التقديرية محسوبة من نسبة كل متجر على بنود المنتجات المدفوعة غير الملغاة، بعد انتهاء شهر تقويمي من تاريخ تسجيل حساب مالك المتجر، مع استبعاد رسوم التوصيل. هذه الأرقام لا تثبت التحصيل ولا تغني عن دفتر محاسبي معتمد، ولا يتم جمع عملات مختلفة في رقم واحد."}</p>
    </> : <div className={styles.empty}>{en ? "No report data is available." : "لا توجد بيانات تقرير متاحة."}</div>}
    <footer className={styles.footer}>SOUQ STYLE · {en ? "Operational and financial reports" : "تقارير تشغيلية ومالية"}</footer>
  </main>;
}

export default function AdminReportsPage() { return <AdminRoute><ReportsContent/></AdminRoute>; }

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, CircleDollarSign, CreditCard, FileCheck2, PackageCheck, RefreshCw, ShieldCheck, Star, Store, Wallet } from "lucide-react";
import { AdminRoute } from "../components/ProtectedRoute";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Textarea } from "../components/Textarea";
import { getSellerApplications } from "../endpoints/admin/seller-applications_GET.schema";
import { postReviewSeller } from "../endpoints/admin/review-seller_POST.schema";
import { getPendingPayments } from "../endpoints/admin/pending-payments_GET.schema";
import { postReviewPayment } from "../endpoints/admin/review-payment_POST.schema";
import { getAdminPaymentMethods } from "../endpoints/admin/payment-methods_GET.schema";
import { postSavePaymentMethod } from "../endpoints/admin/save-payment-method_POST.schema";
import { postTogglePaymentMethod } from "../endpoints/admin/toggle-payment-method_POST.schema";
import { getPendingProducts } from "../endpoints/admin/pending-products_GET.schema";
import { postReviewProduct } from "../endpoints/admin/review-product_POST.schema";
import superjson from "superjson";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./admin.module.css";

function AdminDashboard() {
  const { language: lang, setLanguage: setLang, en } = useAppLanguage();
  const [applications, setApplications] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [methods, setMethods] = useState<any[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [provider, setProvider] = useState("Local wallet");
  const [methodKey, setMethodKey] = useState("local-wallet");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [instructionsAr, setInstructionsAr] = useState("");
  const [instructionsEn, setInstructionsEn] = useState("");

  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const [apps, pending, paymentMethods, pendingProducts, overviewResponse] = await Promise.all([getSellerApplications(), getPendingPayments(), getAdminPaymentMethods(), getPendingProducts(), fetch("/_api/admin/overview", { credentials: "include" })]);
      const overviewPayload = superjson.parse<any>(await overviewResponse.text());
      if (!overviewResponse.ok) throw new Error(overviewPayload.error || "تعذر تحميل مؤشرات المنصة");
      setApplications(apps.applications); setPayments(pending.payments); setMethods(paymentMethods.methods); setProducts(pendingProducts.products);
      setOverview(overviewPayload);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل لوحة الإدارة"); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);

  const reviewSeller = async (id: string, decision: "approve" | "reject") => {
    setBusyId(id); setError(""); setNotice("");
    try {
      await postReviewSeller({ storeId: id, decision });
      setNotice(en ? "Seller application reviewed." : "تم تحديث حالة طلب المتجر.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث طلب المتجر"); }
    finally { setBusyId(""); }
  };

  const reviewPayment = async (id: string, decision: "confirm" | "reject") => {
    setBusyId(id); setError(""); setNotice("");
    try {
      await postReviewPayment({ paymentId: id, decision });
      setNotice(en ? "Payment review saved." : "تم حفظ قرار مراجعة الدفعة.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر مراجعة الدفعة"); }
    finally { setBusyId(""); }
  };

  const reviewProduct = async (id: string, decision: "approve" | "reject") => {
    setBusyId(id); setError(""); setNotice("");
    try {
      await postReviewProduct({ productId: id, decision });
      setNotice(en ? "Product review saved." : "تم حفظ قرار مراجعة المنتج.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر مراجعة المنتج"); }
    finally { setBusyId(""); }
  };

  const saveMethod = async (event: React.FormEvent) => {
    event.preventDefault(); setBusyId("method"); setError(""); setNotice("");
    try {
      await postSavePaymentMethod({ methodKey, provider, nameAr, nameEn, accountName, accountNumber, instructionsAr, instructionsEn, currency: "YER" });
      setNotice(en ? "Payment method saved. It is disabled until you activate it." : "تم حفظ وسيلة الدفع، وهي غير مفعلة حتى تقوم بتفعيلها.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ وسيلة الدفع"); }
    finally { setBusyId(""); }
  };

  const toggleMethod = async (id: string, active: boolean) => {
    setBusyId(id); setError(""); setNotice("");
    try {
      await postTogglePaymentMethod({ methodId: id, active });
      setNotice(active ? (en ? "Payment option activated." : "تم تفعيل وسيلة الدفع.") : (en ? "Payment option disabled." : "تم إيقاف وسيلة الدفع."));
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث وسيلة الدفع"); }
    finally { setBusyId(""); }
  };

  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <header className={styles.header}>
        <Link to="/" className={styles.brand}><span>S.</span> SOUQ STYLE <small>{en ? "ADMINISTRATION" : "لوحة الإدارة"}</small></Link>
        <div><button className={styles.language} onClick={() => setLang(en ? "ar" : "en")}>{en ? "العربية" : "English"}</button><Link to="/" className={styles.backLink}>{en ? <><ArrowLeft size={15}/> Store</> : <><ArrowRight size={15}/> المتجر</>}</Link></div>
      </header>
      <section className={styles.intro}>
        <div className={styles.eyebrow}>{en ? "CONTROL CENTER" : "مركز التحكم"}</div>
        <h1>{en ? "Marketplace administration" : "إدارة سوق ستايل"}</h1>
        <p>{en ? "Review sellers and payment receipts, and configure the local transfer options shown at checkout." : "اعتماد البائعين، ومراجعة إيصالات التحويل، وإعداد وسائل الدفع المحلية التي تظهر للعملاء عند إتمام الطلب."}</p>
      </section>
      {error && <div className={styles.error}>{error}</div>}
      {notice && <div className={styles.notice}>{notice}</div>}
      <div className={styles.toolbar}><span>{en ? "Live database workspace" : "بيانات الإدارة من قاعدة البيانات الحية"}</span><Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw size={15}/>{loading ? (en ? "Refreshing…" : "جارٍ التحديث…") : (en ? "Refresh" : "تحديث")}</Button></div>

      <section className={styles.stats}>
        <div><Store/><b>{overview?.stores?.total ?? "—"}</b><span>{en ? "Registered stores" : "إجمالي المتاجر"}</span></div>
        <div><BadgeCheck/><b>{overview?.stores?.byStatus?.active ?? 0}</b><span>{en ? "Active stores" : "المتاجر النشطة"}</span></div>
        <div><PackageCheck/><b>{overview?.products?.total ?? "—"}</b><span>{en ? "Total products" : "إجمالي المنتجات"}</span></div>
        <div><Star/><b>{overview?.products?.featured ?? 0}</b><span>{en ? "Featured products" : "المنتجات المميزة"}</span></div>
        <div><FileCheck2/><b>{overview?.orders?.total ?? "—"}</b><span>{en ? "Orders" : "إجمالي الطلبات"}</span></div>
        <div><CircleDollarSign/><b>{overview?.sales?.paidOrderCount ?? 0}</b><span>{en ? "Paid orders" : "الطلبات المدفوعة"}</span></div>
        <div><Wallet/><b>{Number(overview?.sales?.paidStoreSubtotal ?? 0).toLocaleString(en ? "en-US" : "ar-YE")}</b><span>{en ? "Paid store sales · YER" : "مبيعات المتاجر المدفوعة · ر.ي"}</span></div>
        <div><PackageCheck/><b>{(overview?.inventory?.lowStockVariants ?? 0) + (overview?.inventory?.outOfStockVariants ?? 0)}</b><span>{en ? "Low / out-of-stock variants" : "خيارات مخزون منخفض أو نافد"}</span></div>
      </section>

      <nav className={styles.quickLinks} aria-label="روابط إدارة المنصة">
        <Link to="/admin/management"><Building2 size={17}/><span><b>إدارة المتاجر والمنتجات</b><small>الحالات والعمولات والاعتماد والتمييز</small></span><ArrowLeft size={15}/></Link>
        <Link to="/admin/accounts"><ShieldCheck size={17}/><span><b>إدارة المستخدمين والحسابات</b><small>بحث المستخدمين وتعليق الحسابات وإبطال الجلسات</small></span><ArrowLeft size={15}/></Link>
        <Link to="/admin/reports"><CircleDollarSign size={17}/><span><b>تقارير مدير المنصة</b><small>المبيعات والمدفوعات والعروض والمخزون</small></span><ArrowLeft size={15}/></Link>
        <Link to="/admin/finance"><Wallet size={17}/><span><b>التسويات والسجل المالي</b><small>دفعات الاستلام والاسترداد وتحصيل العمولات</small></span><ArrowLeft size={15}/></Link>
        <Link to="/admin/coupons"><BadgeCheck size={17}/><span><b>إدارة كوبونات الخصم</b><small>إنشاء الأكواد وتحديد حدود الاستخدام وفترات الصلاحية</small></span><ArrowLeft size={15}/></Link>
        <Link to="/admin/reviews"><ShieldCheck size={17}/><span><b>مراجعة بلاغات التقييمات</b><small>إخفاء التقييمات المسيئة أو إعادتها وإغلاق البلاغات</small></span><ArrowLeft size={15}/></Link>
      </nav>

      <section className={styles.section}>
        <div className={styles.sectionTitle}><PackageCheck/><div><h2>{en ? "Products awaiting approval" : "المنتجات بانتظار الاعتماد"}</h2><p>{en ? "Only approved products appear in the public storefront." : "لا تظهر المنتجات في واجهة العملاء إلا بعد اعتمادها من الإدارة."}</p></div></div>
        {products.length === 0 ? <div className={styles.empty}>{en ? "No products awaiting review." : "لا توجد منتجات بانتظار المراجعة."}</div> : products.map((product) => <article className={styles.reviewCard} key={product.id}>
          {product.imageUrl && <img className={styles.productThumb} src={product.imageUrl} alt="" />}
          <div className={styles.cardBody}><span className={styles.pendingTag}>{en ? "PENDING REVIEW" : "بانتظار المراجعة"}</span><h3>{en ? product.titleEn : product.titleAr}</h3><p>{en ? product.storeEn : product.storeAr} · {Number(product.price).toLocaleString(en ? "en-US" : "ar-YE")} YER</p></div>
          <div className={styles.cardActions}><Button size="sm" onClick={() => reviewProduct(product.id, "approve")} disabled={busyId === product.id}>{en ? "Approve" : "اعتماد"}</Button><Button size="sm" variant="outline" onClick={() => reviewProduct(product.id, "reject")} disabled={busyId === product.id}>{en ? "Reject" : "رفض"}</Button></div>
        </article>)}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionTitle}><Building2/><div><h2>{en ? "Seller applications" : "طلبات اعتماد المتاجر"}</h2><p>{en ? "Approve stores before owners can publish products." : "اعتمد المتجر قبل السماح لصاحبه بإضافة المنتجات ورفعها للمراجعة."}</p></div></div>
        {applications.length === 0 ? <div className={styles.empty}>{en ? "No pending seller applications." : "لا توجد طلبات متاجر بانتظار المراجعة."}</div> : applications.map((app) => <article className={styles.reviewCard} key={app.id}>
          <div className={styles.cardBody}><span className={styles.pendingTag}>{en ? "PENDING" : "قيد المراجعة"}</span><h3>{en ? app.nameEn : app.nameAr}</h3><p>{app.ownerFullName || app.ownerName} · {app.ownerPhone || app.ownerEmail}</p><small>{[app.businessAddress, app.city, app.country, app.businessCategory, app.licenseNumber ? `ترخيص: ${app.licenseNumber}` : ""].filter(Boolean).join(" · ")}</small><small>{en ? app.descriptionEn : app.descriptionAr}</small></div>
          <div className={styles.cardActions}><Button size="sm" onClick={() => reviewSeller(app.id, "approve")} disabled={busyId === app.id}>{en ? "Approve" : "اعتماد"}</Button><Button size="sm" variant="outline" onClick={() => reviewSeller(app.id, "reject")} disabled={busyId === app.id}>{en ? "Reject" : "رفض"}</Button></div>
        </article>)}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionTitle}><FileCheck2/><div><h2>{en ? "Online transfer receipts" : "مراجعة إيصالات التحويل"}</h2><p>{en ? "A payment is not marked as paid until an administrator confirms the receipt." : "لا يتم تسجيل الدفعة مدفوعة إلا بعد فحص الإيصال واعتماده من الإدارة."}</p></div></div>
        {payments.length === 0 ? <div className={styles.empty}>{en ? "No receipts awaiting review." : "لا توجد إيصالات بانتظار المراجعة."}</div> : payments.map((payment) => <article className={styles.reviewCard} key={payment.paymentId}>
          <div className={styles.cardBody}><span className={styles.pendingTag}>{en ? "AWAITING VERIFICATION" : "بانتظار التحقق"}</span><h3>{en ? "Order #" : "الطلب رقم "} {payment.orderNumber}</h3><p>{payment.buyerName} · {payment.buyerEmail}</p><b className={styles.amount}>{Number(payment.amount).toLocaleString(en ? "en-US" : "ar-YE")} {payment.currency}</b>{payment.receiptUrl ? <a className={styles.receiptLink} href={payment.receiptUrl} target="_blank" rel="noreferrer">{en ? "Open private receipt" : "فتح إيصال التحويل الخاص"}</a> : <small>{en ? "No receipt uploaded yet." : "لم يرفع العميل الإيصال بعد."}</small>}</div>
          <div className={styles.cardActions}><Button size="sm" disabled={busyId === payment.paymentId || !payment.receiptUrl} onClick={() => reviewPayment(payment.paymentId, "confirm")}>{en ? "Confirm payment" : "تأكيد الدفع"}</Button><Button size="sm" variant="outline" disabled={busyId === payment.paymentId} onClick={() => reviewPayment(payment.paymentId, "reject")}>{en ? "Reject" : "رفض"}</Button></div>
        </article>)}
      </section>

      <section className={styles.section}>
        <div className={styles.sectionTitle}><CreditCard/><div><h2>{en ? "Payment methods" : "وسائل الدفع الإلكتروني"}</h2><p>{en ? "Add your authorized Yemeni wallet or bank merchant details. New methods start disabled." : "أضف بيانات محفظتك أو حسابك التجاري المرخص في اليمن. تبدأ وسيلة الدفع الجديدة متوقفة حتى تفعيلها."}</p></div></div>
        <form className={styles.methodForm} onSubmit={saveMethod}>
          <label>{en ? "Method key (English, unique)" : "رمز الوسيلة (إنجليزي وفريد)"}<Input required value={methodKey} onChange={(e) => setMethodKey(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="kuraimi-wallet"/></label>
          <label>{en ? "Provider" : "اسم مزود الخدمة"}<Input required value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="Kuraimi / One Cash / Wallet"/></label>
          <label>{en ? "Display name (Arabic)" : "اسم العرض بالعربية"}<Input required value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="محفظة الكريمي"/></label>
          <label>{en ? "Display name (English)" : "اسم العرض بالإنجليزية"}<Input required value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Kuraimi Wallet"/></label>
          <label>{en ? "Account holder" : "اسم صاحب الحساب"}<Input required value={accountName} onChange={(e) => setAccountName(e.target.value)}/></label>
          <label>{en ? "Merchant wallet / account number" : "رقم المحفظة أو الحساب التجاري"}<Input required value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)}/></label>
          <label>{en ? "Instructions (Arabic)" : "تعليمات الدفع بالعربية"}<Textarea value={instructionsAr} onChange={(e) => setInstructionsAr(e.target.value)} rows={3}/></label>
          <label>{en ? "Instructions (English)" : "تعليمات الدفع بالإنجليزية"}<Textarea value={instructionsEn} onChange={(e) => setInstructionsEn(e.target.value)} rows={3}/></label>
          <div className={styles.formFooter}><p>{en ? "Only enter an account that you are authorized to use for marketplace collections." : "أدخل فقط حسابًا تجاريًا تملك صلاحية استخدامه لتحصيل مدفوعات السوق."}</p><Button type="submit" disabled={busyId === "method"}>{en ? "Save payment method" : "حفظ وسيلة الدفع"}</Button></div>
        </form>
        <div className={styles.methodsList}>{methods.map((method) => <article className={styles.methodRow} key={method.id}><div><b>{en ? method.nameEn : method.nameAr}</b><small>{method.provider} · {method.accountNumber || (en ? "No account entered" : "لم يضف رقم حساب")}</small></div><span className={method.isActive ? styles.activeTag : styles.inactiveTag}>{method.isActive ? (en ? "Active" : "مفعلة") : (en ? "Disabled" : "متوقفة")}</span><Button size="sm" variant="outline" onClick={() => toggleMethod(method.id, !method.isActive)} disabled={busyId === method.id}>{method.isActive ? (en ? "Disable" : "إيقاف") : (en ? "Activate" : "تفعيل")}</Button></article>)}</div>
      </section>
      <footer className={styles.footer}>SOUQ STYLE · {en ? "Admin workspace" : "لوحة المدير"}</footer>
    </main>
  );
}

export default function AdminPage() {
  return <AdminRoute><AdminDashboard /></AdminRoute>;
}
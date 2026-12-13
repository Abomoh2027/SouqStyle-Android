import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock3, Package, PackageCheck, Receipt, RefreshCw, Upload } from "lucide-react";
import { useAuth } from "../helpers/useAuth";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { getMyOrders } from "../endpoints/orders/my_GET.schema";
import { postReceiptUploadUrl } from "../endpoints/payments/receipt-upload-url_POST.schema";
import { postSubmitReceipt } from "../endpoints/payments/submit-receipt_POST.schema";
import { postRequestRefund } from "../endpoints/orders/request-refund_POST.schema";
import styles from "./orders.module.css";
import { UserRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";

type Order = Awaited<ReturnType<typeof getMyOrders>>["orders"][number];

function OrdersPageContent() {
  const { authState } = useAuth();
  const { language: lang, setLanguage: setLang, en } = useAppLanguage();
  const [orders, setOrders] = useState<Order[]>([]);
  const [files, setFiles] = useState<Record<string, File>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [refundReasons, setRefundReasons] = useState<Record<string, string>>({});

  const refresh = async () => {
    setLoading(true); setError("");
    try { const result = await getMyOrders(); setOrders(result.orders); }
    catch (err) { setError(err instanceof Error ? err.message : "تعذر تحميل الطلبات"); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (authState.type === "authenticated") refresh(); else setLoading(false); }, [authState.type]);

  const uploadReceipt = async (orderId: string) => {
    const file = files[orderId];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type) || file.size > 6 * 1024 * 1024) {
      setError(en ? "Use an image or PDF up to 6 MB." : "استخدم صورة أو PDF بحجم أقل من 6 ميجابايت."); return;
    }
    setBusyId(orderId); setError(""); setNotice("");
    try {
      const result = await postReceiptUploadUrl({ orderId, contentType: file.type as "image/jpeg" | "image/png" | "image/webp" | "application/pdf", sizeBytes: file.size });
      const upload = await fetch(result.presignedUrl, { method: "PUT", headers: result.headers, body: file });
      if (!upload.ok) throw new Error(en ? "Receipt upload failed." : "فشل رفع الإيصال.");
      await postSubmitReceipt({ orderId, filename: result.filename });
      setFiles((current) => { const next = { ...current }; delete next[orderId]; return next; });
      setNotice(en ? "Receipt sent for administrator verification." : "تم إرسال الإيصال إلى الإدارة للتحقق منه.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "تعذر إرسال الإيصال"); }
    finally { setBusyId(""); }
  };

  const requestRefund = async (orderId: string) => {
    const reason = (refundReasons[orderId] || "").trim();
    if (reason.length < 5) { setError(en ? "Describe the reason in at least 5 characters." : "اكتب سبب الاسترداد في خمسة أحرف على الأقل."); return; }
    setBusyId(orderId); setError(""); setNotice("");
    try {
      await postRequestRefund({ orderId, reason });
      setRefundReasons((current) => ({ ...current, [orderId]: "" }));
      setNotice(en ? "Refund request submitted for review." : "تم إرسال طلب الاسترداد إلى الإدارة للمراجعة.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "تعذر إرسال طلب الاسترداد"); }
    finally { setBusyId(""); }
  };

  const statusText = (status: string) => {
    const values: Record<string, [string, string]> = {
      placed: ["تم استلام الطلب", "Order placed"], confirmed: ["تم تأكيد الطلب", "Confirmed"],
      processing: ["قيد التجهيز", "Processing"], shipped: ["تم الشحن", "Shipped"],
      delivered: ["تم التسليم", "Delivered"], cancelled: ["ملغي", "Cancelled"],
      refunded: ["مسترد", "Refunded"],
    };
    return values[status]?.[en ? 1 : 0] || status;
  };
  const paymentText = (status: string) => {
    const values: Record<string, [string, string]> = {
      unpaid: ["غير مدفوع", "Unpaid"], pending: ["بانتظار التحقق", "Pending verification"],
      paid: ["مدفوع", "Paid"], failed: ["يتطلب إيصالًا جديدًا", "New receipt required"], refunded: ["مسترد", "Refunded"],
    };
    return values[status]?.[en ? 1 : 0] || status;
  };
  const filteredOrders = orders.filter((order) => {
    const matchesStatus = statusFilter === "all" || order.status === statusFilter;
    const query = searchText.trim().toLowerCase();
    const matchesSearch = !query || order.orderNumber.toLowerCase().includes(query) ||
      order.items.some((item) => item.titleAr.toLowerCase().includes(query) || item.titleEn.toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });
  const orderStages = ["placed", "confirmed", "processing", "shipped", "delivered"];
  const stageLabels: Record<string, [string, string]> = {
    placed: ["استلام", "Received"], confirmed: ["تأكيد", "Confirmed"], processing: ["تجهيز", "Preparing"],
    shipped: ["شحن", "Shipped"], delivered: ["تسليم", "Delivered"],
  };

  if (authState.type === "loading") return <main className={styles.page}><div className={styles.stateCard}>{en ? "Loading…" : "جارٍ التحميل…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.stateCard}><h1>{en ? "Sign in to see your orders" : "سجّل الدخول لمتابعة طلباتك"}</h1><Link className={styles.primaryLink} to="/login">{en ? "Sign in" : "تسجيل الدخول"}</Link></div></main>;

  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <header className={styles.header}><Link to="/" className={styles.brand}><span>S.</span> SOUQ STYLE</Link><div><button className={styles.language} onClick={() => setLang(en ? "ar" : "en")}>{en ? "العربية" : "English"}</button><Link to="/" className={styles.backLink}>{en ? <><ArrowLeft size={15}/> Store</> : <><ArrowRight size={15}/> المتجر</>}</Link></div></header>
      <section className={styles.intro}><div className={styles.eyebrow}>{en ? "YOUR ACCOUNT" : "حسابك"}</div><h1>{en ? "My orders" : "طلباتي"}</h1><p>{en ? "Track each order and submit a receipt when you pay by local transfer." : "تابع حالة كل طلب، وأرسل إيصال التحويل عند اختيار الدفع الإلكتروني."}</p></section>
      {error && <div className={styles.error}>{error}</div>}
      {notice && <div className={styles.notice}><CheckCircle2 size={17}/>{notice}</div>}
      <div className={styles.toolbar}><span>{en ? `${filteredOrders.length} of ${orders.length} orders` : `${filteredOrders.length} من أصل ${orders.length} طلب`}</span><Button size="sm" variant="outline" onClick={refresh} disabled={loading}><RefreshCw size={15}/>{en ? "Refresh" : "تحديث"}</Button></div>
      <div className={styles.filterPanel}>
        <label>{en ? "Find an order" : "ابحث عن طلب"}<Input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder={en ? "Order number or product…" : "رقم الطلب أو اسم المنتج…"} /></label>
        <label>{en ? "Filter by status" : "تصفية حسب الحالة"}<select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">{en ? "All orders" : "كل الطلبات"}</option>
          <option value="placed">{en ? "Order placed" : "تم استلام الطلب"}</option>
          <option value="confirmed">{en ? "Confirmed" : "تم التأكيد"}</option>
          <option value="processing">{en ? "Processing" : "قيد التجهيز"}</option>
          <option value="shipped">{en ? "Shipped" : "تم الشحن"}</option>
          <option value="delivered">{en ? "Delivered" : "تم التسليم"}</option>
          <option value="cancelled">{en ? "Cancelled" : "ملغي"}</option>
          <option value="refunded">{en ? "Refunded" : "مسترد"}</option>
        </select></label>
      </div>
      {loading ? <div className={styles.stateCard}>{en ? "Loading your order history…" : "جارٍ تحميل سجل الطلبات…"}</div> : orders.length === 0 ? <div className={styles.stateCard}><Package size={35}/><h2>{en ? "No orders yet" : "لا توجد طلبات بعد"}</h2><p>{en ? "Your next favourite find is waiting." : "اكتشف القطع التي تناسب أسلوبك وابدأ التسوق."}</p><Link to="/" className={styles.primaryLink}>{en ? "Explore the store" : "تصفح المتجر"}</Link></div> : <section className={styles.ordersList}>
        {filteredOrders.length === 0 ? <div className={styles.stateCard}><Package size={30}/><h2>{en ? "No matching orders" : "لا توجد طلبات مطابقة"}</h2><p>{en ? "Try another order number or status." : "جرّب رقم طلب آخر أو اختر حالة مختلفة."}</p><Button size="sm" variant="outline" onClick={() => { setSearchText(""); setStatusFilter("all"); }}>{en ? "Clear filters" : "مسح عوامل التصفية"}</Button></div> : filteredOrders.map((order) => <article className={styles.orderCard} key={order.id}>
          <div className={styles.orderTop}><div><span className={styles.orderLabel}>{en ? "ORDER" : "الطلب"}</span><h2>#{order.orderNumber}</h2><small>{new Date(order.createdAt).toLocaleString(en ? "en-US" : "ar-YE")}</small></div><span className={styles.statusBadge}>{statusText(order.status)}</span></div>
          {!["cancelled","refunded"].includes(order.status) && <div className={styles.timeline}>
            <div className={styles.timelineTrack}><span style={{ width: `${Math.max(0, orderStages.indexOf(order.status)) / (orderStages.length - 1) * 100}%` }} /></div>
            <div className={styles.timelineLabels}>{orderStages.map((stage,index) => <span key={stage} className={orderStages.indexOf(order.status) >= index ? styles.timelineDone : ""}><i />{stageLabels[stage]?.[en ? 1 : 0]}</span>)}</div>
          </div>}
          <div className={styles.items}>{order.items.map((item) => <div key={item.id}><span>{en ? item.titleEn : item.titleAr} <small>{item.size || ""} {item.color || ""} × {item.quantity}</small></span><b>{Number(item.lineTotal).toLocaleString(en ? "en-US" : "ar-YE")} {order.currency}</b></div>)}</div>
          <div className={styles.orderBottom}><span>{en ? "Payment" : "الدفع"}: <b>{paymentText(order.paymentStatus)}</b></span><span>{en ? "Delivery" : "التوصيل"}: {Number(order.shippingTotal).toLocaleString(en ? "en-US" : "ar-YE")} {order.currency}</span><strong>{en ? "Total: " : "الإجمالي: "}{Number(order.total).toLocaleString(en ? "en-US" : "ar-YE")} {order.currency}</strong></div>
          {order.paymentMethod === "online" && ["pending", "failed"].includes(order.paymentStatus) && <div className={styles.receiptBox}><div><Receipt size={18}/><span>{order.paymentStatus === "failed" ? (en ? "The previous receipt was not approved. Upload a corrected receipt to try again." : "لم تتم الموافقة على الإيصال السابق. ارفع إيصالًا صحيحًا لإعادة المراجعة.") : order.receiptSubmitted ? (en ? "Receipt submitted — waiting for review." : "تم إرسال الإيصال — بانتظار مراجعة الإدارة.") : (en ? "Upload your transfer receipt." : "ارفع إيصال التحويل.")}</span></div>{(order.paymentStatus === "failed" || !order.receiptSubmitted) && <><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { const file = e.target.files?.[0]; if (file) setFiles((current) => ({ ...current, [order.id]: file })); }}/><Button size="sm" disabled={!files[order.id] || busyId === order.id} onClick={() => uploadReceipt(order.id)}>{busyId === order.id ? (en ? "Uploading…" : "جارٍ الرفع…") : (order.paymentStatus === "failed" ? (en ? "Resubmit receipt" : "إعادة إرسال الإيصال") : (en ? "Send receipt" : "إرسال الإيصال"))}<Upload size={14}/></Button></>}</div>}
          {order.refundRequestStatus && <div className={styles.receiptBox}><div><Receipt size={18}/><span>{en ? `Refund request status: ${order.refundRequestStatus}. A request is not a completed refund.` : `حالة طلب الاسترداد: ${order.refundRequestStatus}. إرسال الطلب لا يعني أن المبلغ قد استُرد.`}</span></div></div>}
          {order.status === "delivered" && order.paymentStatus === "paid" && !order.refundRequestStatus && <div className={styles.receiptBox}><div><Receipt size={18}/><span>{en ? "Need a refund? Submit the reason. The platform will review it; funds are returned only after the manual transfer is completed." : "تحتاج إلى استرداد؟ اكتب السبب وأرسله للمراجعة. لا يُعاد المبلغ إلا بعد إتمام التحويل اليدوي من الإدارة."}</span></div><Input value={refundReasons[order.id] || ""} onChange={(e) => setRefundReasons((current) => ({ ...current, [order.id]: e.target.value }))} placeholder={en ? "Reason for refund" : "سبب طلب الاسترداد"}/><Button size="sm" variant="outline" disabled={(refundReasons[order.id] || "").trim().length < 5 || busyId === order.id} onClick={() => requestRefund(order.id)}>{en ? "Request refund" : "طلب استرداد"}</Button></div>}
        </article>)}
      </section>}
      <footer className={styles.footer}>SOUQ STYLE · {en ? "Your orders, all in one place." : "كل طلباتك في مكان واحد."}</footer>
    </main>
  );
}

export default function OrdersPage() {
  return <UserRoute><OrdersPageContent /></UserRoute>;
}
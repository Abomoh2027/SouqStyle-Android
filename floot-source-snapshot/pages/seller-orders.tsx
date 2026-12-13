import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Package, RefreshCw, Truck } from "lucide-react";
import { useAuth } from "../helpers/useAuth";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { getSellerOrders } from "../endpoints/seller/orders_GET.schema";
import { postUpdateSellerOrder } from "../endpoints/seller/update-order_POST.schema";
import styles from "./seller-orders.module.css";
import { StoreOrdersRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";

type SellerOrder = Awaited<ReturnType<typeof getSellerOrders>>["orders"][number];

function SellerOrdersPageContent() {
  const { authState } = useAuth();
  const { language: lang, setLanguage: setLang, en } = useAppLanguage();
  const canUpdateOrders = authState.type === "authenticated" && (authState.user.role === "admin" || authState.user.storeAccess?.some((store) => store.status === "active" && (store.permissions.includes("*") || store.permissions.includes("orders.update"))));
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [tracking, setTracking] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const refresh = async () => {
    setLoading(true); setError("");
    try { const result = await getSellerOrders(); setOrders(result.orders); }
    catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل الطلبات"); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (authState.type === "authenticated") refresh(); else setLoading(false); }, [authState.type]);

  const update = async (order: SellerOrder, status: "accepted" | "processing" | "shipped" | "delivered" | "cancelled") => {
    setBusyId(order.sellerOrderId); setError(""); setNotice("");
    try {
      await postUpdateSellerOrder({ sellerOrderId: order.sellerOrderId, status, trackingNumber: tracking[order.sellerOrderId] || order.trackingNumber || "", sellerNote: order.sellerNote || "" });
      setNotice(en ? "Order status updated." : "تم تحديث حالة الطلب.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث حالة الطلب"); }
    finally { setBusyId(""); }
  };

  const statusLabel: Record<string, [string, string]> = {
    new: ["جديد", "New"], accepted: ["تم القبول", "Accepted"], processing: ["قيد التجهيز", "Processing"],
    shipped: ["تم الشحن", "Shipped"], delivered: ["تم التسليم", "Delivered"], cancelled: ["ملغي", "Cancelled"],
  };
  const getActions = (status: string) => {
    if (status === "new") return [{ value: "accepted" as const, label: en ? "Accept order" : "قبول الطلب" }, { value: "cancelled" as const, label: en ? "Cancel" : "إلغاء" }];
    if (status === "accepted") return [{ value: "processing" as const, label: en ? "Start processing" : "بدء التجهيز" }, { value: "cancelled" as const, label: en ? "Cancel" : "إلغاء" }];
    if (status === "processing") return [{ value: "shipped" as const, label: en ? "Mark as shipped" : "تسجيل الشحن" }, { value: "cancelled" as const, label: en ? "Cancel" : "إلغاء" }];
    if (status === "shipped") return [{ value: "delivered" as const, label: en ? "Mark as delivered" : "تسجيل التسليم" }];
    return [];
  };
  const filteredOrders = orders.filter((order) => {
    const matchesStatus = statusFilter === "all" || order.status === statusFilter;
    const query = searchText.trim().toLowerCase();
    const matchesSearch = !query || String(order.orderNumber).toLowerCase().includes(query) ||
      String(order.buyerName || "").toLowerCase().includes(query) ||
      order.items.some((item) => String(item.titleAr || "").toLowerCase().includes(query) || String(item.titleEn || "").toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });
  const statusCounts = {
    new: orders.filter((order) => order.status === "new").length,
    processing: orders.filter((order) => order.status === "accepted" || order.status === "processing").length,
    shipped: orders.filter((order) => order.status === "shipped").length,
    delivered: orders.filter((order) => order.status === "delivered").length,
  };

  if (authState.type === "loading") return <main className={styles.page}><div className={styles.stateCard}>{en ? "Loading…" : "جارٍ التحميل…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.stateCard}><h1>{en ? "Sign in to manage your orders" : "سجّل الدخول لإدارة الطلبات"}</h1><Link className={styles.primaryLink} to="/login">{en ? "Sign in" : "تسجيل الدخول"}</Link></div></main>;

  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <header className={styles.header}><Link to="/" className={styles.brand}><span>S.</span> SOUQ STYLE</Link><div><button className={styles.language} onClick={() => setLang(en ? "ar" : "en")}>{en ? "العربية" : "English"}</button><Link to="/workspace" className={styles.backLink}>{en ? <><ArrowLeft size={15}/> Workspace</> : <><ArrowRight size={15}/> مساحة العمل</>}</Link></div></header>
      <section className={styles.intro}><div className={styles.eyebrow}>{en ? "SELLER ORDERS" : "طلبات متجرك"}</div><h1>{en ? "Orders from your customers" : "طلبات عملاء متجرك"}</h1><p>{en ? "You can only see orders containing products from your own store." : "تعرض هذه الصفحة الطلبات التي تحتوي على منتجات من متجرك فقط."}</p></section>
      {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}><CheckCircle2 size={17}/>{notice}</div>}
      <div className={styles.toolbar}><span>{en ? `${filteredOrders.length} of ${orders.length} seller orders` : `${filteredOrders.length} من أصل ${orders.length} طلب`}</span><Button size="sm" variant="outline" onClick={refresh} disabled={loading}><RefreshCw size={15}/>{en ? "Refresh" : "تحديث"}</Button></div>
      <div className={styles.filterPanel}>
        <label>{en ? "Search orders" : "البحث في الطلبات"}<Input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder={en ? "Order number, buyer or product…" : "رقم الطلب أو العميل أو المنتج…"} /></label>
        <label>{en ? "Order status" : "حالة الطلب"}<select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">{en ? "All statuses" : "كل الحالات"}</option>
          <option value="new">{en ? "New" : "جديد"}</option>
          <option value="accepted">{en ? "Accepted" : "تم القبول"}</option>
          <option value="processing">{en ? "Processing" : "قيد التجهيز"}</option>
          <option value="shipped">{en ? "Shipped" : "تم الشحن"}</option>
          <option value="delivered">{en ? "Delivered" : "تم التسليم"}</option>
          <option value="cancelled">{en ? "Cancelled" : "ملغي"}</option>
        </select></label>
      </div>
      <div className={styles.metrics}>
        <button type="button" onClick={() => setStatusFilter("new")} className={statusFilter === "new" ? styles.metricActive : ""}><b>{statusCounts.new}</b><span>{en ? "New" : "جديدة"}</span></button>
        <button type="button" onClick={() => setStatusFilter("processing")} className={statusFilter === "processing" ? styles.metricActive : ""}><b>{statusCounts.processing}</b><span>{en ? "In progress" : "قيد التنفيذ"}</span></button>
        <button type="button" onClick={() => setStatusFilter("shipped")} className={statusFilter === "shipped" ? styles.metricActive : ""}><b>{statusCounts.shipped}</b><span>{en ? "Shipped" : "مشحونة"}</span></button>
        <button type="button" onClick={() => setStatusFilter("delivered")} className={statusFilter === "delivered" ? styles.metricActive : ""}><b>{statusCounts.delivered}</b><span>{en ? "Delivered" : "تم تسليمها"}</span></button>
      </div>
      {loading ? <div className={styles.stateCard}>{en ? "Loading orders…" : "جارٍ تحميل الطلبات…"}</div> : orders.length === 0 ? <div className={styles.stateCard}><Package size={34}/><h2>{en ? "No orders yet" : "لا توجد طلبات بعد"}</h2><p>{en ? "Orders containing your products will appear here." : "ستظهر هنا الطلبات التي تحتوي على منتجات متجرك."}</p><Link to="/seller" className={styles.primaryLink}>{en ? "Back to seller space" : "العودة لمساحة البائع"}</Link></div> : <section className={styles.ordersList}>
        {filteredOrders.length === 0 ? <div className={styles.stateCard}><Package size={30}/><h2>{en ? "No matching orders" : "لا توجد طلبات مطابقة"}</h2><p>{en ? "Change the search phrase or status filter." : "غيّر كلمات البحث أو اختر حالة أخرى."}</p><Button variant="outline" size="sm" onClick={() => { setSearchText(""); setStatusFilter("all"); }}>{en ? "Clear filters" : "مسح عوامل التصفية"}</Button></div> : filteredOrders.map((order) => {
          const address = order.shippingAddress || {};
          const actions = getActions(order.status).filter((action) =>
            action.value !== "cancelled" || (order.paymentMethod !== "online" && order.paymentStatus !== "paid")
          );
          return <article className={styles.orderCard} key={order.sellerOrderId}>
            <div className={styles.orderTop}><div><span className={styles.orderLabel}>{en ? "ORDER" : "الطلب"}</span><h2>#{order.orderNumber}</h2><small>{new Date(order.createdAt).toLocaleString(en ? "en-US" : "ar-YE")}</small></div><span className={styles.statusBadge}>{statusLabel[order.status]?.[en ? 1 : 0] || order.status}</span></div>
            <div className={styles.items}>{order.items.map((item) => <div key={item.id}><span>{en ? item.titleEn : item.titleAr}<small>{item.size || ""} {item.color || ""} · × {item.quantity}</small></span><b>{Number(item.lineTotal).toLocaleString(en ? "en-US" : "ar-YE")} {en ? "YER" : "ر.ي"}</b></div>)}</div>
            <div className={styles.buyer}><b>{en ? "Delivery details" : "بيانات التوصيل"}</b><span>{String(address.recipientName || order.buyerName)} · {String(address.phone || "")}</span><span>{[address.city, address.area, address.streetAddress].filter(Boolean).map(String).join(" · ")}</span><span>{en ? "Delivery fee: " : "رسوم التوصيل: "}{Number(order.shippingFee).toLocaleString(en ? "en-US" : "ar-YE")} {en ? "YER" : "ر.ي"}</span><span>{en ? "Payment: " : "الدفع: "}{order.paymentMethod === "online" ? (en ? "Electronic transfer" : "تحويل إلكتروني") : (en ? "Cash on delivery" : "عند الاستلام")} · {order.paymentStatus === "paid" ? (en ? "Paid" : "مدفوع") : order.paymentStatus === "pending" ? (en ? "Payment pending" : "بانتظار الدفع") : (en ? "Unpaid" : "غير مدفوع")}</span>{(order.paymentMethod === "online" || order.paymentStatus === "paid") && <small className={styles.orderLabel}>{en ? "Cancellation requires manual payment settlement with platform administration." : "يتطلب الإلغاء مراجعة وتسوية يدوية للدفع مع إدارة المنصة."}</small>}</div>
            {actions.length > 0 && canUpdateOrders && <div className={styles.actions}>{(actions.some((a) => a.value === "shipped")) && <label>{en ? "Tracking number" : "رقم التتبع"}<Input value={tracking[order.sellerOrderId] ?? order.trackingNumber ?? ""} onChange={(e) => setTracking((current) => ({ ...current, [order.sellerOrderId]: e.target.value }))} placeholder={en ? "Optional" : "اختياري"}/></label>}<div>{actions.map((action) => <Button key={action.value} size="sm" variant={action.value === "cancelled" ? "outline" : "primary"} disabled={busyId === order.sellerOrderId} onClick={() => update(order, action.value)}>{action.label}<Truck size={14}/></Button>)}</div></div>}
            {actions.length > 0 && !canUpdateOrders && <small className={styles.orderLabel}>{en ? "Read-only access" : "صلاحية عرض فقط؛ لا تملك إذن تحديث الطلب"}</small>}
          </article>;
        })}
      </section>}
      <footer className={styles.footer}>SOUQ STYLE · {en ? "Seller order management" : "إدارة طلبات البائع"}</footer>
    </main>
  );
}

export default function SellerOrdersPage() {
  return <StoreOrdersRoute><SellerOrdersPageContent /></StoreOrdersRoute>;
}
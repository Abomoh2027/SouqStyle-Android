import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, Globe2, Package, RefreshCw, Search, ShieldCheck, Star, Store } from "lucide-react";
import { AdminRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { postManageStore } from "../endpoints/admin/manage-store_POST.schema";
import { postManageProduct } from "../endpoints/admin/manage-product_POST.schema";
import superjson from "superjson";
import styles from "./admin-management.module.css";

type StoreRow = {
  id: string; nameAr: string; nameEn: string; ownerName: string; ownerEmail: string; ownerPhone: string | null;
  status: string; commissionRate: string; city: string | null; country: string; logoUrl: string | null;
  productCount: number; activeProducts: number; pendingProducts: number; offerCount: number; activeOffers: number;
  inventoryUnits: number; lowStockVariants: number; outOfStockVariants: number; paidSales: string; paidSalesByCurrency: Array<{ currency: string; sales: string }>; paidOrderCount: number;
};
type ProductRow = {
  id: string; titleAr: string; titleEn: string; storeAr: string; storeEn: string; categoryAr: string | null;
  price: string; currency: string; compareAtPrice: string | null; status: string; featured: boolean; imageUrl: string | null;
  variantCount: number; stockUnits: number; lowStock: boolean; outOfStock: boolean;
};

const storeStates = [
  { value: "all", label: "كل الحالات", labelEn: "All statuses" },
  { value: "pending", label: "قيد المراجعة", labelEn: "Pending review" },
  { value: "active", label: "نشط", labelEn: "Active" },
  { value: "suspended", label: "موقوف", labelEn: "Suspended" },
  { value: "rejected", label: "مرفوض", labelEn: "Rejected" },
];
const productStates = [
  { value: "all", label: "كل الحالات", labelEn: "All statuses" },
  { value: "pending_review", label: "قيد المراجعة", labelEn: "Pending review" },
  { value: "active", label: "نشط", labelEn: "Active" },
  { value: "paused", label: "متوقف", labelEn: "Paused" },
  { value: "rejected", label: "مرفوض", labelEn: "Rejected" },
];

function StoreCard({ store, busy, en, onStatus }: {
  store: StoreRow; busy: boolean; en: boolean; onStatus: (status: "active" | "suspended" | "rejected" | "pending") => void;
}) {
  const status = ({ pending: en ? "Pending review" : "قيد المراجعة", active: en ? "Active" : "نشط", suspended: en ? "Suspended" : "موقوف", rejected: en ? "Rejected" : "مرفوض" } as Record<string, string>)[store.status] || store.status;
  const number = (value: number) => value.toLocaleString(en ? "en-US" : "ar-YE");
  const currencySales = store.paidSalesByCurrency?.length
    ? store.paidSalesByCurrency.map((item) => `${Number(item.sales).toLocaleString(en ? "en-US" : "ar-YE")} ${item.currency}`).join(" · ")
    : `${Number(store.paidSales).toLocaleString(en ? "en-US" : "ar-YE")} YER`;
  return <article className={styles.storeCard}>
    <div className={styles.storeIdentity}>
      {store.logoUrl ? <img src={store.logoUrl} alt="" /> : <span className={styles.storeLogo}><Store size={20}/></span>}
      <div><div className={styles.rowTitle}><h3>{en ? (store.nameEn || store.nameAr) : store.nameAr}</h3><span className={styles.status} data-state={store.status}>{status}</span></div>
        <p>{en ? store.nameAr : store.nameEn} · {store.city || (en ? "City not specified" : "المدينة غير محددة")} · {store.country}</p>
        <small>{store.ownerName} · {store.ownerEmail}{store.ownerPhone ? " · " + store.ownerPhone : ""}</small>
      </div>
    </div>
    <div className={styles.metrics}>
      <span><b>{number(store.productCount)}</b> {en ? "Products" : "المنتجات"}</span><span><b>{number(store.activeProducts)}</b> {en ? "Active" : "النشطة"}</span>
      <span><b>{number(store.pendingProducts)}</b> {en ? "Awaiting approval" : "تنتظر الاعتماد"}</span><span><b>{number(store.paidOrderCount)}</b> {en ? "Paid orders" : "الطلبات المدفوعة"}</span>
      <span><b>{currencySales}</b> {en ? "Paid sales" : "المبيعات المدفوعة"}</span><span><b>{number(store.inventoryUnits)}</b> {en ? "Inventory units" : "وحدات المخزون"}</span>
      <span><b>{store.activeOffers}/{store.offerCount}</b> {en ? "Active offers" : "العروض النشطة"}</span>
      <span className={store.lowStockVariants || store.outOfStockVariants ? styles.warningMetric : ""}><b>{number(store.lowStockVariants + store.outOfStockVariants)}</b> {en ? "Low / out-of-stock variants" : "خيارات مخزون منخفض/نافد"}</span>
    </div>
    <div className={styles.storeActions}>
      <div className={styles.commission}>
        <span>{en ? "Platform fee" : "عمولة المنصة"}</span>
        <strong>1%</strong>
        <small>{en ? "After the one-month trial" : "بعد انتهاء الشهر التجريبي"}</small>
      </div>
      <div className={styles.actionButtons}>
        {store.status !== "active" && <button className={styles.primaryAction} disabled={busy} onClick={() => onStatus("active")}>{en ? "Approve / activate" : "اعتماد / تفعيل"}</button>}
        {store.status === "active" && <button className={styles.warningAction} disabled={busy} onClick={() => onStatus("suspended")}>{en ? "Suspend" : "إيقاف مؤقت"}</button>}
        {store.status !== "rejected" && store.status !== "active" && <button className={styles.dangerAction} disabled={busy} onClick={() => onStatus("rejected")}>{en ? "Reject" : "رفض"}</button>}
        {store.status === "rejected" && <button className={styles.secondaryAction} disabled={busy} onClick={() => onStatus("pending")}>{en ? "Return to review" : "إعادة للمراجعة"}</button>}
      </div>
    </div>
  </article>;
}

function ProductCard({ product, busy, en, onUpdate }: {
  product: ProductRow; busy: boolean; en: boolean; onUpdate: (payload: { status?: "active" | "pending_review" | "paused" | "rejected"; featured?: boolean }) => void;
}) {
  const status = ({ pending_review: en ? "Pending review" : "قيد المراجعة", active: en ? "Active" : "نشط", paused: en ? "Paused" : "متوقف", rejected: en ? "Rejected" : "مرفوض" } as Record<string, string>)[product.status] || product.status;
  return <article className={styles.productCard}>
    {product.imageUrl ? <img className={styles.productImage} src={product.imageUrl} alt="" /> : <span className={styles.productPlaceholder}><Package size={23}/></span>}
    <div className={styles.productInfo}>
      <div className={styles.rowTitle}><h3>{en ? (product.titleEn || product.titleAr) : product.titleAr}</h3><span className={styles.status} data-state={product.status}>{status}</span></div>
      <p>{en ? product.titleAr : product.titleEn} · {en ? "Store" : "متجر"} {en ? (product.storeEn || product.storeAr) : product.storeAr}</p>
      <div className={styles.productMeta}><b>{Number(product.price).toLocaleString(en ? "en-US" : "ar-YE")} {product.currency || "YER"}</b>{product.compareAtPrice && <del>{Number(product.compareAtPrice).toLocaleString(en ? "en-US" : "ar-YE")}</del>}<span>{product.categoryAr || (en ? "General" : "متنوع")}</span></div>
      <div className={styles.productMeta}><span>{product.variantCount} {en ? "variants" : "خيارات"}</span><span className={product.outOfStock || product.lowStock ? styles.stockWarning : ""}>{product.stockUnits} {en ? "units available" : "وحدة متاحة"}</span>{product.outOfStock && <strong>{en ? "Out of stock" : "نافد"}</strong>}{product.lowStock && !product.outOfStock && <strong>{en ? "Low stock" : "مخزون منخفض"}</strong>}</div>
    </div>
    <div className={styles.productActions}>
      {product.status !== "active" && <button className={styles.primaryAction} disabled={busy} onClick={() => onUpdate({ status: "active" })}>{en ? "Approve and activate" : "اعتماد وتفعيل"}</button>}
      {product.status === "active" && <button className={styles.warningAction} disabled={busy} onClick={() => onUpdate({ status: "paused" })}>{en ? "Pause listing" : "إيقاف العرض"}</button>}
      {product.status !== "rejected" && <button className={styles.dangerAction} disabled={busy} onClick={() => onUpdate({ status: "rejected", featured: false })}>{en ? "Reject" : "رفض"}</button>}
      {product.status === "rejected" && <button className={styles.secondaryAction} disabled={busy} onClick={() => onUpdate({ status: "pending_review", featured: false })}>{en ? "Return to review" : "إعادة للمراجعة"}</button>}
      <button className={product.featured ? styles.featuredAction : styles.secondaryAction} disabled={busy || product.status !== "active"} onClick={() => onUpdate({ featured: !product.featured })}><Star size={14} fill={product.featured ? "currentColor" : "none"}/>{product.featured ? (en ? "Remove featured" : "إلغاء التمييز") : (en ? "Feature product" : "تمييز المنتج")}</button>
    </div>
  </article>;
}

function ManagementContent() {
  const { setLanguage, en } = useAppLanguage();
  const [tab, setTab] = useState<"stores" | "products">("stores");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ status: filter, q: appliedQuery });
      const endpoint = tab === "stores" ? "/_api/admin/stores" : "/_api/admin/products";
      const response = await fetch(`${endpoint}?${params.toString()}`, { credentials: "include" });
      const payload = superjson.parse<{ stores?: StoreRow[]; products?: ProductRow[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load management data." : "تعذر تحميل بيانات الإدارة"));
      if (tab === "stores") setStores(payload.stores || []); else setProducts(payload.products || []);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load data." : "تعذر تحميل البيانات")); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, [tab, filter, appliedQuery]);

  const runStoreUpdate = async (storeId: string, payload: { status?: "active" | "pending" | "suspended" | "rejected" }) => {
    setBusyId(storeId); setError(""); setNotice("");
    try { await postManageStore({ storeId, ...payload }); setNotice(en ? "Store update saved and recorded in the audit log." : "تم حفظ تحديث المتجر وسُجل في سجل التدقيق."); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not update the store." : "تعذر تحديث المتجر")); }
    finally { setBusyId(""); }
  };
  const runProductUpdate = async (productId: string, payload: { status?: "active" | "pending_review" | "paused" | "rejected"; featured?: boolean }) => {
    setBusyId(productId); setError(""); setNotice("");
    try { await postManageProduct({ productId, ...payload }); setNotice(en ? "Product updated and review history saved." : "تم تحديث المنتج وحفظ سجل المراجعة."); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not update the product." : "تعذر تحديث المنتج")); }
    finally { setBusyId(""); }
  };

  const filters = tab === "stores" ? storeStates : productStates;
  const currentCount = tab === "stores" ? stores.length : products.length;
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/admin" className={styles.brand}><ShieldCheck size={19}/> {en ? "Souq Style" : "سوق ستايل"} <small>{en ? "Marketplace administration" : "إدارة المنصة"}</small></Link><nav><Link to="/admin/reports">{en ? "Reports" : "التقارير"}</Link><Link to="/workspace">{en ? "Workspace" : "مساحة العمل"}</Link><Link to="/">{en ? "Store" : "المتجر"}</Link><button onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button></nav></header>
    <section className={styles.intro}><span>MARKETPLACE OPERATIONS</span><h1>{en ? "Stores and product management" : "إدارة المتاجر والمنتجات"}</h1><p>{en ? "Review store and product applications, activate or suspend stores, monitor activity and inventory, and record administrator decisions. The platform fee is 1% after the one-month trial." : "مراجعة طلبات المتاجر والمنتجات، تفعيل المتاجر أو إيقافها، متابعة مؤشرات النشاط والمخزون، وتوثيق قرارات الإدارة. عمولة المنصة ثابتة عند 1% بعد انتهاء الشهر التجريبي."}</p></section>
    <section className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.tabs}>
          <button className={tab === "stores" ? styles.selectedTab : ""} onClick={() => { setTab("stores"); setFilter("all"); }}><Store size={16}/> {en ? "Stores" : "المتاجر"}</button>
          <button className={tab === "products" ? styles.selectedTab : ""} onClick={() => { setTab("products"); setFilter("all"); }}><Package size={16}/> {en ? "Products" : "المنتجات"}</button>
        </div>
        <button className={styles.refresh} onClick={refresh} disabled={loading}><RefreshCw size={15}/> {en ? "Refresh" : "تحديث"}</button>
      </div>
      <form className={styles.filters} onSubmit={(event) => { event.preventDefault(); setAppliedQuery(query.trim()); }}>
        <label className={styles.search}><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={en ? "Search by name, owner or store…" : "ابحث بالاسم أو اسم المالك أو المتجر..."}/><button type="submit">{en ? "Search" : "بحث"}</button></label>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={en ? "Filter status" : "تصفية الحالة"}>{filters.map((item) => <option value={item.value} key={item.value}>{en ? item.labelEn : item.label}</option>)}</select>
      </form>
      <div className={styles.resultLine}><b>{currentCount}</b> {en ? "results in the current filter" : "نتيجة ضمن الفلتر الحالي"} {loading ? (en ? "· Loading…" : "· جارٍ التحميل…") : ""}</div>
      {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}>{notice}</div>}
      {loading ? <div className={styles.empty}>{en ? "Loading records…" : "جارٍ تحميل السجلات…"}</div> : tab === "stores" ? (stores.length ? <div className={styles.list}>{stores.map((store) => <StoreCard key={store.id} store={store} en={en} busy={busyId === store.id} onStatus={(status) => runStoreUpdate(store.id, { status })}/>)}</div> : <div className={styles.empty}><Building2 size={26}/><b>{en ? "No matching stores" : "لا توجد متاجر مطابقة"}</b><span>{en ? "New stores appear after an application is submitted." : "ستظهر المتاجر الجديدة بعد تقديم طلب التسجيل."}</span></div>) : (products.length ? <div className={styles.list}>{products.map((product) => <ProductCard key={product.id} product={product} en={en} busy={busyId === product.id} onUpdate={(payload) => runProductUpdate(product.id, payload)}/>)}</div> : <div className={styles.empty}><Package size={26}/><b>{en ? "No matching products" : "لا توجد منتجات مطابقة"}</b><span>{en ? "Try another filter or search." : "جرّب تغيير الفلتر أو البحث."}</span></div>)}
      <p className={styles.note}><BadgeCheck size={14}/> {en ? "Administrative decisions are executed on the server and preserved in the audit log. Suspended or rejected products are not shown in the public marketplace." : "القرارات الإدارية تُنفذ في الخادم وتُحفظ في سجل التدقيق. لا تُعرض المنتجات الموقوفة أو المرفوضة في السوق العام."}</p>
    </section>
    <footer className={styles.footer}>SOUQ STYLE · {en ? "Marketplace operations center" : "مركز تشغيل السوق"}</footer>
  </main>;
}

export default function AdminManagementPage() { return <AdminRoute><ManagementContent/></AdminRoute>; }

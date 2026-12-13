import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BadgeCheck, Clock3, ImagePlus, PackagePlus, Percent, Store, Truck, Upload, XCircle } from "lucide-react";
import { useAuth } from "../helpers/useAuth";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Textarea } from "../components/Textarea";
import { getCatalog } from "../endpoints/marketplace/catalog_GET.schema";
import { getMyStore } from "../endpoints/seller/my-store_GET.schema";
import { postApplyStore } from "../endpoints/seller/apply-store_POST.schema";
import { postProductUploadUrl } from "../endpoints/seller/product-upload-url_POST.schema";
import { postCreateProduct } from "../endpoints/seller/create-product_POST.schema";
import { postUpdateStoreShippingFee } from "../endpoints/seller/shipping-settings_POST.schema";
import { getMerchantFeeSummary, type MerchantFeeSummary } from "../endpoints/seller/fee-summary_GET.schema";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./seller.module.css";

export default function SellerPage() {
  const { authState } = useAuth();
  const { language: lang, setLanguage: setLang, en } = useAppLanguage();
  const [store, setStore] = useState<any>(null);
  const [shippingFee, setShippingFee] = useState("0");
  const [feeSummary, setFeeSummary] = useState<MerchantFeeSummary | null>(null);
  const [feeSummaryLoading, setFeeSummaryLoading] = useState(false);
  const [feeSummaryError, setFeeSummaryError] = useState("");
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [aboutAr, setAboutAr] = useState("");
  const [aboutEn, setAboutEn] = useState("");
  const [ownerFullName, setOwnerFullName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("اليمن");
  const [businessCategory, setBusinessCategory] = useState<"clothing" | "shoes" | "bags" | "accessories" | "mixed">("mixed");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [price, setPrice] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sizes, setSizes] = useState("S, M, L, XL");
  const [colors, setColors] = useState("أسود, بيج");
  const [stock, setStock] = useState("5");
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (authState.type !== "authenticated") { setLoading(false); return; }
    setOwnerFullName(authState.user.displayName || "");
    let alive = true;
    if (authState.user.role === "seller") {
      setFeeSummaryLoading(true);
      setFeeSummaryError("");
      getMerchantFeeSummary()
        .then(({ summary }) => { if (alive) setFeeSummary(summary); })
        .catch((e) => {
          if (alive) setFeeSummaryError(e instanceof Error ? e.message : "تعذر تحميل ملخص الرسوم");
        })
        .finally(() => { if (alive) setFeeSummaryLoading(false); });
    } else {
      setFeeSummary(null);
      setFeeSummaryLoading(false);
      setFeeSummaryError("");
    }
    Promise.all([getMyStore(), getCatalog()]).then(([s, c]) => {
      if (!alive) return;
      setStore(s.store);
      setCategories(c.categories);
      if (s.store) { setNameAr(s.store.nameAr); setNameEn(s.store.nameEn); setShippingFee(String(s.store.shippingFee ?? "0")); }
    }).catch((e) => { if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل بيانات المتجر"); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [authState.type, authState.type === "authenticated" ? authState.user.id : null]);

  const applyStore = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const result = await postApplyStore({ nameAr, nameEn, descriptionAr: aboutAr, descriptionEn: aboutEn, ownerFullName, ownerPhone, businessAddress, city, country: country || "اليمن", businessCategory, licenseNumber });
      setStore({ id: result.store.id, nameAr: result.store.nameAr, nameEn: result.store.nameEn, status: result.store.status });
      setNotice(en ? "Your store application has been submitted for review." : "تم إرسال طلب متجرك بنجاح، وهو الآن بانتظار اعتماد الإدارة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر إرسال الطلب"); }
    finally { setBusy(false); }
  };

  const chooseImage = (file?: File) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setError(en ? "Choose JPEG, PNG, WebP or AVIF up to 8 MB." : "اختر صورة بصيغة JPEG أو PNG أو WebP أو AVIF وبحجم أقل من 8 ميجابايت."); return;
    }
    setImage(file); setPreview(URL.createObjectURL(file));
  };

  const createProduct = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (!image) throw new Error(en ? "A product photo is required." : "يرجى اختيار صورة للمنتج.");
      const sizeList = sizes.split(",").map((x) => x.trim()).filter(Boolean);
      const colorList = colors.split(",").map((x) => x.trim()).filter(Boolean);
      if (!sizeList.length || !colorList.length || sizeList.length * colorList.length > 40) throw new Error(en ? "Use 1–40 size/color combinations." : "يجب أن يكون عدد خيارات المقاس واللون من 1 إلى 40.");
      const imageUrls: string[] = [];
      if (image) {
        const upload = await postProductUploadUrl({ storeId: store.id, contentType: image.type as "image/jpeg" | "image/png" | "image/webp" | "image/avif", sizeBytes: image.size });
        const put = await fetch(upload.presignedUrl, { method: "PUT", headers: upload.headers, body: image });
        if (!put.ok) throw new Error(en ? "Image upload failed." : "فشل رفع الصورة.");
        imageUrls.push(upload.publicUrl);
      }
      const quantity = Math.max(0, Math.floor(Number(stock) || 0));
      const variants = sizeList.flatMap((sizeLabel, sizeIndex) => colorList.map((colorLabel, colorIndex) => ({ sizeLabel, colorLabel, stockQuantity: quantity, sku: store.id.slice(0, 6) + "-" + sizeIndex + "-" + colorIndex })));
      await postCreateProduct({ storeId: store.id, titleAr, titleEn, descriptionAr, descriptionEn, categoryId: categoryId || null, brand: "", price: Number(price), imageUrls, variants });
      setNotice(en ? "Product submitted for administrator review." : "تم حفظ المنتج وإرساله لمراجعة الإدارة قبل ظهوره للعملاء.");
      setTitleAr(""); setTitleEn(""); setDescriptionAr(""); setDescriptionEn(""); setPrice(""); setImage(null); setPreview("");
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not save product." : "تعذر حفظ المنتج.")); }
    finally { setBusy(false); }
  };

  const saveShippingFee = async () => {
    if (!store?.id) return;
    const amount = Number(shippingFee);
    if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < 0 || amount > 100000) {
      setError(en ? "Enter a whole-number delivery fee from 0 to 100,000 YER." : "أدخل رسوم توصيل صحيحة من 0 إلى 100,000 ريال يمني.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const saved = await postUpdateStoreShippingFee({ storeId: store.id, shippingFee: amount });
      setStore((current: any) => current ? { ...current, shippingFee: saved.shippingFee } : current);
      setNotice(en ? "Store delivery fee saved. Orders will use this fee unless free delivery applies." : "تم حفظ رسوم توصيل المتجر. ستُطبّق على الطلبات ما لم ينطبق شرط التوصيل المجاني.");
    } catch (e) {
      setError(e instanceof Error ? e.message : (en ? "Could not save delivery fee." : "تعذر حفظ رسوم التوصيل."));
    } finally { setBusy(false); }
  };

  if (authState.type === "loading" || loading) return <main className={styles.page}><div className={styles.stateCard}>{en ? "Loading seller space…" : "جارٍ تحميل مساحة البائع…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.stateCard}><Store size={35}/><h1>{en ? "Open your own store" : "افتح متجرك الخاص"}</h1><p>{en ? "Sign in or register first, then apply to sell." : "سجّل الدخول أو أنشئ حسابًا أولًا، ثم أرسل طلب فتح المتجر."}</p><Link to="/login" className={styles.primaryLink}>{en ? "Sign in / Register" : "تسجيل الدخول أو إنشاء حساب"}</Link><Link to="/" className={styles.backLink}>{en ? "Back to marketplace" : "العودة إلى السوق"}</Link></div></main>;

  const status = store?.status || "";
  const storeAccess = authState.type === "authenticated" ? authState.user.storeAccess?.find((item) => item.storeId === store?.id) || authState.user.storeAccess?.[0] : undefined;
  const canCreateProducts = Boolean(storeAccess?.permissions.includes("*") || storeAccess?.permissions.includes("products.create"));
  const canManageTeam = Boolean(storeAccess?.isOwner);
  const canManageShipping = Boolean(storeAccess?.isOwner || storeAccess?.permissions.includes("*") || storeAccess?.permissions.includes("shipping.manage"));
  const canViewOrders = Boolean(storeAccess?.permissions.includes("*") || storeAccess?.permissions.includes("orders.view"));
  const canManageOffers = Boolean(storeAccess?.permissions.includes("*") || storeAccess?.permissions.some((permission) => permission.startsWith("offers.")));
  const trialEndDate = feeSummary?.trial_ends_at ? new Date(feeSummary.trial_ends_at) : null;
  const trialDaysRemaining = trialEndDate && !Number.isNaN(trialEndDate.getTime())
    ? Math.max(0, Math.ceil((trialEndDate.getTime() - Date.now()) / 86400000))
    : 0;
  const feeDate = trialEndDate && !Number.isNaN(trialEndDate.getTime())
    ? trialEndDate.toLocaleDateString(en ? "en-US" : "ar-YE", { year: "numeric", month: "long", day: "numeric" })
    : "—";
  const formatMoney = (value: number, currency: string) =>
    `${Number(value || 0).toLocaleString(en ? "en-US" : "ar-YE", { maximumFractionDigits: 2 })} ${currency === "YER" ? (en ? "YER" : "ر.ي") : currency}`;
  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <header className={styles.header}>
        <Link to="/workspace" className={styles.brand}><span>S.</span> SOUQ STYLE</Link>
        <div><button className={styles.language} onClick={() => setLang(en ? "ar" : "en")}>{en ? "العربية" : "English"}</button><Link to="/" className={styles.backLink}>{en ? <><ArrowLeft size={15}/> Marketplace</> : <><ArrowRight size={15}/> السوق</>}</Link></div>
      </header>
      <section className={styles.intro}>
        <div className={styles.eyebrow}>{en ? "SELLER SPACE" : "مساحة البائع"}</div>
        <h1>{en ? "Build your shop. Share your style." : "أنشئ متجرك.. وشارك أسلوبك."}</h1>
        <p>{en ? "Manage your fashion collection, products and stock in Souq Style." : "أدر تشكيلتك ومنتجاتك ومخزونك داخل سوق ستايل، ووسّع وصول منتجاتك إلى العملاء."}</p>
      </section>
      {error && <div className={styles.error}><XCircle size={18}/>{error}</div>}
      {notice && <div className={styles.notice}>{notice}</div>}
      {feeSummaryLoading && <section className={styles.feeLoading}>{en ? "Loading platform fee details…" : "جارٍ تحميل تفاصيل رسوم المنصة…"}</section>}
      {feeSummaryError && <div className={styles.error}><XCircle size={18}/>{feeSummaryError}</div>}
      {feeSummary && <section className={styles.feePanel}>
        <div className={styles.feeHeader}>
          <div className={styles.feeIcon}><Percent size={21}/></div>
          <div className={styles.feeHeading}>
            <div className={styles.eyebrow}>{en ? "MERCHANT BILLING" : "الفوترة ورسوم المنصة"}</div>
            <h2>{en ? "Your platform fee" : "رسوم استخدام التطبيق"}</h2>
            <p>{en ? "One month free from account registration, then each store's configured rate on paid product sales." : "شهر تجريبي واحد من تاريخ تسجيل الحساب، ثم تُحتسب نسبة كل متجر على مبيعات المنتجات المدفوعة."}</p>
          </div>
          <span className={feeSummary.trial_active ? styles.feeTrialBadge : styles.feeActiveBadge}>
            {feeSummary.trial_active ? (en ? "Free trial" : "فترة تجريبية") : (en ? "Commission billing" : "احتساب العمولة")}
          </span>
        </div>
        <div className={styles.feeOverview}>
          <article>
            <span>{en ? "Trial ends" : "تاريخ انتهاء التجربة"}</span>
            <strong>{feeDate}</strong>
            <small>{feeSummary.trial_active
              ? (en ? `${trialDaysRemaining} day(s) remaining` : `متبقي ${trialDaysRemaining} يومًا`)
              : (en ? "Your trial has ended" : "انتهت الفترة التجريبية")}</small>
          </article>
          <article>
            <span>{en ? "Default platform rate" : "النسبة الافتراضية للمنصة"}</span>
            <strong>{feeSummary.commission_rate_pct}%</strong>
            <small>{feeSummary.trial_active
              ? (en ? "Current rate: 0%" : "النسبة الحالية: 0%")
              : (en ? "The rate for each store is shown below." : "تظهر النسبة الفعلية لكل متجر أدناه.")}</small>
          </article>
        </div>
        <div className={styles.feeBasis}>
          {en
            ? "The fee is calculated on product line totals after product offers. Shipping fees are excluded."
            : "تُحسب الرسوم على قيمة بنود المنتجات المسجلة في الطلب بعد عروض المنتجات، ولا تشمل رسوم التوصيل."}
        </div>
        {feeSummary.stores.length > 0 ? <div className={styles.feeStores}>
          {feeSummary.stores.map((feeStore) => <article className={styles.feeStore} key={feeStore.store_id}>
            <div className={styles.feeStoreTitle}>
              <strong>{feeStore.store_name}</strong>
              <span>{feeStore.currency_code}</span>
            </div>
            <div className={styles.feeStoreMetrics}>
              <div><span>{en ? "Total product sales" : "إجمالي مبيعات المنتجات"}</span><b>{formatMoney(feeStore.product_sales_total, feeStore.currency_code)}</b></div>
              <div><span>{en ? "Sales subject to fee" : "المبيعات الخاضعة للرسوم"}</span><b>{formatMoney(feeStore.product_sales_base, feeStore.currency_code)}</b></div>
              <div><span>{en ? "Store commission rate" : "نسبة عمولة المتجر"}</span><b>{feeStore.commission_rate_pct}% {feeSummary.trial_active ? (en ? "(trial: 0%)" : "(خلال التجربة: 0%)") : ""}</b></div>
              <div><span>{en ? "Recorded commission" : "إجمالي العمولة المسجلة"}</span><b>{formatMoney(feeStore.commission_total, feeStore.currency_code)}</b></div>
              <div><span>{en ? "Fee due" : "العمولة الصافية المستحقة"}</span><b>{formatMoney(feeStore.commission_due, feeStore.currency_code)}</b></div>
              <div><span>{en ? "Collected" : "العمولة المحصّلة"}</span><b>{formatMoney(feeStore.commission_collected, feeStore.currency_code)}</b></div>
              <div><span>{en ? "Refund credits" : "أرصدة دائنة من الاستردادات"}</span><b>{formatMoney(feeStore.commission_credit, feeStore.currency_code)}</b></div>
            </div>
            {feeStore.commission_unrecorded_estimate > 0.01 && <div className={styles.feeBasis}>{en ? `The estimated fee exceeds the recorded ledger by ${formatMoney(feeStore.commission_unrecorded_estimate, feeStore.currency_code)}. It is not marked as due until a matching sale entry is recorded.` : `يوجد فرق تقديري قدره ${formatMoney(feeStore.commission_unrecorded_estimate, feeStore.currency_code)} بين العمولة المحسوبة ودفتر القيود. لا يُعد هذا الفرق مستحقًا للتحصيل حتى يُسجل قيد المبيعات المطابق.`}</div>}
          </article>)}
        </div> : <div className={styles.feeEmpty}>
          {en ? "Store sales and commission details will appear here after your store is connected and starts recording orders." : "ستظهر مبيعات المتجر وتفاصيل العمولة هنا بعد ربط متجرك وبدء تسجيل الطلبات."}
        </div>}
      </section>}

      {!store && <section className={styles.panel}>
        <div className={styles.panelHeading}><Store size={23}/><div><h2>{en ? "Apply to open a store" : "طلب فتح متجر جديد"}</h2><p>{en ? "Store applications are reviewed by the marketplace team." : "تراجع الإدارة الطلب قبل السماح بعرض المنتجات للبيع."}</p></div></div>
        <form onSubmit={applyStore} className={styles.formGrid}>
          <label>{en ? "Store name in Arabic" : "اسم المتجر بالعربية"}<Input required minLength={2} value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder="مثال: دار الأناقة"/></label>
          <label>{en ? "Store name in English" : "اسم المتجر بالإنجليزية"}<Input required minLength={2} value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Dar Al Anaqa"/></label>
          <label>{en ? "Store description in Arabic" : "نبذة عن المتجر بالعربية"}<Textarea value={aboutAr} onChange={(e) => setAboutAr(e.target.value)} rows={3}/></label>
          <label>{en ? "Store description in English" : "نبذة عن المتجر بالإنجليزية"}<Textarea value={aboutEn} onChange={(e) => setAboutEn(e.target.value)} rows={3}/></label>
          <label>{en ? "Store owner's full name" : "اسم صاحب المتجر الأساسي"}<Input required value={ownerFullName} onChange={(e) => setOwnerFullName(e.target.value)} placeholder={en ? "Full legal name" : "الاسم الكامل لصاحب المتجر"}/></label>
          <label>{en ? "Mobile number" : "رقم الموبايل"}<Input required type="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="+967 7XXXXXXXX"/></label>
          <label>{en ? "Business address" : "عنوان المتجر"}<Input required value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} placeholder={en ? "Street, district, landmark" : "الشارع والحي وأقرب معلم"}/></label>
          <label>{en ? "City" : "المدينة"}<Input required value={city} onChange={(e) => setCity(e.target.value)} placeholder={en ? "City" : "المدينة"}/></label>
          <label>{en ? "Country" : "الدولة"}<Input required value={country} onChange={(e) => setCountry(e.target.value)}/></label>
          <label>{en ? "Store category" : "نوع نشاط المتجر"}<select value={businessCategory} onChange={(e) => setBusinessCategory(e.target.value as typeof businessCategory)}><option value="mixed">{en ? "Mixed fashion" : "ملابس وأحذية وشنط متنوعة"}</option><option value="clothing">{en ? "Clothing" : "ملابس"}</option><option value="shoes">{en ? "Shoes" : "أحذية"}</option><option value="bags">{en ? "Bags" : "شنط وحقائب"}</option><option value="accessories">{en ? "Accessories" : "إكسسوارات"}</option></select></label>
          <label>{en ? "Commercial / license number (optional)" : "رقم السجل أو الترخيص (اختياري)"}<Input value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)}/></label>
          <div className={styles.full}><Button type="submit" disabled={busy}>{busy ? (en ? "Submitting…" : "جارٍ الإرسال…") : (en ? "Submit for approval" : "إرسال طلب الاعتماد")}</Button></div>
        </form>
      </section>}

      {store && <section className={styles.statusPanel}>
        <div className={styles.statusIcon}>{status === "active" ? <BadgeCheck/> : <Clock3/>}</div>
        <div className={styles.statusText}><div className={styles.eyebrow}>{en ? "YOUR STORE" : "متجرك"}</div><h2>{en ? store.nameEn : store.nameAr}</h2><p>{status === "active" ? (en ? "Approved. You can add products; each product is reviewed before going live." : "تم اعتماد متجرك. يمكنك إضافة المنتجات، وسيتم مراجعتها قبل ظهورها للعملاء.") : status === "rejected" ? (en ? "Your application was not approved. Contact support for details." : "لم تتم الموافقة على طلبك. تواصل مع الدعم لمعرفة التفاصيل.") : (en ? "Your application is awaiting administrator review." : "طلب متجرك قيد المراجعة من الإدارة.")}</p></div>
        <span className={status === "active" ? styles.approved : styles.statusBadge}>{status === "active" ? (en ? "Approved" : "معتمد") : status === "rejected" ? (en ? "Rejected" : "مرفوض") : (en ? "Pending" : "قيد المراجعة")}</span>
      </section>}

      {store && status === "active" && canManageShipping && <section className={styles.panel}>
        <div className={styles.panelHeading}><Truck size={23}/><div><h2>{en ? "Store delivery fee" : "إعداد رسوم توصيل المتجر"}</h2><p>{en ? "Set the delivery fee charged for this store's orders." : "حدد رسوم التوصيل التي يتحملها طلب هذا المتجر."}</p></div></div>
        <div className={styles.formGrid}>
          <label>{en ? "Delivery fee (YER)" : "رسوم التوصيل (ريال يمني)"}<Input type="number" min="0" max="100000" step="1" value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} /></label>
          <div className={styles.full}><p>{en ? "Free delivery applies when this store's discounted products subtotal is 8,000 YER or more. The fee is saved per store and included in checkout totals." : "يصبح التوصيل مجانيًا عندما تبلغ قيمة منتجات هذا المتجر بعد الخصومات 8,000 ريال يمني أو أكثر. تُحفظ الرسوم لكل متجر وتُضاف إلى إجمالي الطلب عند الدفع."}</p><Button type="button" disabled={busy} onClick={saveShippingFee}>{busy ? (en ? "Saving…" : "جارٍ الحفظ…") : (en ? "Save delivery fee" : "حفظ رسوم التوصيل")}</Button></div>
        </div>
      </section>}

      {store && status === "active" && <div className={styles.ordersLinkRow}><Link to="/workspace">{en ? "Open workspace" : "فتح مساحة العمل"} →</Link>{canViewOrders && <Link to="/seller-orders">{en ? "View store orders" : "عرض طلبات المتجر"} →</Link>}{canManageTeam && <Link to="/seller/team">{en ? "Manage team" : "إدارة فريق المتجر"} →</Link>}{canManageOffers && <Link to="/seller/offers">{en ? "Manage offers" : "إدارة العروض"} →</Link>}</div>}

      {store && status === "active" && !canCreateProducts && <section className={styles.panel}><div className={styles.panelHeading}><BadgeCheck size={23}/><div><h2>{en ? "Your store team access" : "صلاحيات عضويتك في المتجر"}</h2><p>{en ? "You can work only within the permissions assigned by the store owner. Product administration is reserved for the store owner or authorized product managers." : "تعمل داخل المتجر وفق الأذونات التي منحها لك صاحبه. إدارة المنتجات محجوزة لصاحب المتجر أو من يفوضه بصلاحية المنتجات."}</p></div></div></section>}

      {store && status === "active" && canCreateProducts && <section className={styles.panel}>
        <div className={styles.panelHeading}><PackagePlus size={23}/><div><h2>{en ? "Add a product" : "إضافة منتج جديد"}</h2><p>{en ? "Products are reviewed before appearing in the public marketplace." : "تخضع المنتجات للمراجعة قبل نشرها في واجهة السوق."}</p></div></div>
        <form onSubmit={createProduct} className={styles.formGrid}>
          <label>{en ? "Product title (Arabic)" : "اسم المنتج بالعربية"}<Input required value={titleAr} onChange={(e) => setTitleAr(e.target.value)}/></label>
          <label>{en ? "Product title (English)" : "اسم المنتج بالإنجليزية"}<Input required value={titleEn} onChange={(e) => setTitleEn(e.target.value)}/></label>
          <label>{en ? "Price (YER)" : "السعر (ريال يمني)"}<Input required type="number" min="1" step="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="15000"/></label>
          <label>{en ? "Category ID" : "معرّف التصنيف"}<select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">{en ? "Other" : "أخرى"}</option>{categories.map((c) => <option key={c.id} value={c.id}>{en ? c.nameEn : c.nameAr}</option>)}</select></label>
          <label>{en ? "Arabic description" : "الوصف بالعربية"}<Textarea value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)} rows={3}/></label>
          <label>{en ? "English description" : "الوصف بالإنجليزية"}<Textarea value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)} rows={3}/></label>
          <label>{en ? "Sizes, comma-separated" : "المقاسات، افصل بينها بفاصلة"}<Input value={sizes} onChange={(e) => setSizes(e.target.value)}/></label>
          <label>{en ? "Colors, comma-separated" : "الألوان، افصل بينها بفاصلة"}<Input value={colors} onChange={(e) => setColors(e.target.value)}/></label>
          <label>{en ? "Stock per variant" : "الكمية لكل خيار"}<Input type="number" min="0" value={stock} onChange={(e) => setStock(e.target.value)}/></label>
          <div className={styles.uploadField}><span>{en ? "Product image (required)" : "صورة المنتج (مطلوبة)"}</span><label className={styles.uploadBox}>{preview ? <img src={preview} alt="Preview"/> : <><ImagePlus size={28}/><b>{en ? "Choose product image" : "اختر صورة المنتج"}</b><small>{en ? "JPEG / PNG / WebP / AVIF · max 8 MB" : "JPEG / PNG / WebP / AVIF · حتى 8 ميجابايت"}</small></>}<input type="file" required accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => chooseImage(e.target.files?.[0])}/></label></div>
          <div className={styles.full}><Button type="submit" disabled={busy}>{busy ? (en ? "Saving…" : "جارٍ الحفظ…") : (en ? "Save and submit for review" : "حفظ وإرسال للمراجعة")}<Upload size={16}/></Button></div>
        </form>
      </section>}
      <footer className={styles.footer}>SOUQ STYLE · {en ? "Seller workspace" : "مساحة البائعين"}</footer>
    </main>
  );
}
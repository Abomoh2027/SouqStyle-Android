import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BadgePercent, CalendarClock, Edit3, Globe2, PauseCircle, PlayCircle, Plus, RefreshCw, Trash2 } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Textarea } from "../components/Textarea";
import { postCreateOffer } from "../endpoints/seller/offer_POST.schema";
import { postUpdateOffer } from "../endpoints/seller/offer-update_POST.schema";
import { postDeleteOffer } from "../endpoints/seller/offer-delete_POST.schema";
import styles from "./seller-offers.module.css";

type Offer = { id: string; productId: string; titleAr: string; titleEn: string; descriptionAr: string | null; descriptionEn: string | null; offerPrice: string; productTitleAr: string; productTitleEn: string; productPrice: string; startsAt: Date | null; endsAt: Date | null; status: string };
type Product = { id: string; titleAr: string; titleEn: string; price: string };

export default function SellerOffersPage() {
  const { authState } = useAuth();
  const { setLanguage, en } = useAppLanguage();
  const [storeId, setStoreId] = useState("");
  const [store, setStore] = useState<any>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState("");
  const [productId, setProductId] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [offerPrice, setOfferPrice] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");

  const access = authState.type === "authenticated" ? authState.user.storeAccess || [] : [];
  const selectedAccess = access.find((item) => item.storeId === storeId) || access[0];
  const permissions = selectedAccess?.permissions || [];
  const canCreate = permissions.includes("*") || permissions.includes("offers.create");
  const canEdit = permissions.includes("*") || permissions.includes("offers.edit");
  const canDelete = permissions.includes("*") || permissions.includes("offers.delete");

  const refresh = async (id = storeId) => {
    if (!id) { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const response = await fetch(`/_api/seller/offers?storeId=${encodeURIComponent(id)}`, { credentials: "include" });
      const payload = superjson.parse<{ store: any; offers: Offer[]; products: Product[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load store offers." : "تعذر تحميل العروض"));
      setStore(payload.store); setOffers(payload.offers || []); setProducts(payload.products || []);
      if (!productId && payload.products?.[0]) setProductId(payload.products[0].id);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load store offers." : "تعذر تحميل العروض")); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (authState.type === "authenticated") {
      const first = authState.user.storeAccess?.[0]?.storeId || "";
      setStoreId(first);
      if (first) refresh(first); else setLoading(false);
    } else if (authState.type === "unauthenticated") setLoading(false);
  }, [authState.type]);

  const selectedProduct = useMemo(() => products.find((item) => item.id === productId), [products, productId]);
  const resetForm = () => { setEditingId(""); setTitleAr(""); setTitleEn(""); setDescriptionAr(""); setDescriptionEn(""); setOfferPrice(""); setStartsAt(""); setEndsAt(""); };
  const beginEdit = (offer: Offer) => {
    setEditingId(offer.id); setProductId(offer.productId); setTitleAr(offer.titleAr); setTitleEn(offer.titleEn);
    setDescriptionAr(offer.descriptionAr || ""); setDescriptionEn(offer.descriptionEn || ""); setOfferPrice(offer.offerPrice);
    setStartsAt(offer.startsAt ? new Date(offer.startsAt).toISOString().slice(0, 16) : "");
    setEndsAt(offer.endsAt ? new Date(offer.endsAt).toISOString().slice(0, 16) : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (editingId) {
        await postUpdateOffer({ offerId: editingId, titleAr, titleEn, descriptionAr, descriptionEn, offerPrice: Number(offerPrice), startsAt: startsAt ? new Date(startsAt).toISOString() : null, endsAt: endsAt ? new Date(endsAt).toISOString() : null });
        setNotice(en ? "Offer details updated." : "تم تحديث بيانات العرض بنجاح.");
      } else {
        if (!productId) throw new Error(en ? "Choose an approved product first." : "اختر منتجاً معتمداً أولاً.");
        await postCreateOffer({ storeId, productId, titleAr, titleEn, descriptionAr, descriptionEn, offerPrice: Number(offerPrice), startsAt: startsAt ? new Date(startsAt).toISOString() : null, endsAt: endsAt ? new Date(endsAt).toISOString() : null });
        setNotice(en ? "Offer published to the marketplace offers page." : "تم نشر العرض في واجهة العروض العامة.");
      }
      resetForm(); await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not save the offer." : "تعذر حفظ العرض")); }
    finally { setBusy(false); }
  };

  const toggleStatus = async (offer: Offer) => {
    setBusy(true); setError(""); setNotice("");
    try {
      await postUpdateOffer({ offerId: offer.id, status: offer.status === "active" ? "paused" : "active" });
      setNotice(en ? "Offer status updated." : "تم تحديث حالة العرض.");
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not update offer status." : "تعذر تحديث حالة العرض")); }
    finally { setBusy(false); }
  };

  const remove = async (offer: Offer) => {
    if (!window.confirm(en ? "Delete this offer permanently?" : "هل تريد حذف هذا العرض نهائياً؟")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await postDeleteOffer({ offerId: offer.id });
      setNotice(en ? "Offer deleted." : "تم حذف العرض.");
      if (editingId === offer.id) resetForm();
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not delete offer." : "تعذر حذف العرض")); }
    finally { setBusy(false); }
  };

  const money = (value: string) => `${Number(value).toLocaleString(en ? "en-US" : "ar-YE")} ${en ? "YER" : "ريال"}`;
  const statusText = (status: string) => status === "active" ? (en ? "Active" : "نشط") : status === "paused" ? (en ? "Paused" : "متوقف") : status;

  if (authState.type === "loading" || (loading && authState.type === "authenticated")) return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}>{en ? "Loading store offers…" : "جارٍ تحميل مساحة العروض…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}><h1>{en ? "Sign in first" : "سجّل الدخول أولاً"}</h1><Link to="/login">{en ? "Sign in" : "تسجيل الدخول"}</Link></div></main>;
  if (!access.length) return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}><h1>{en ? "No store workspace is linked to your account" : "لا توجد مساحة متجر مرتبطة بحسابك"}</h1><p>{en ? "Apply to open a store or ask its owner to grant you access." : "يمكنك طلب فتح متجر أو التواصل مع صاحب المتجر لمنحك صلاحية."}</p><Link to="/seller">{en ? "Apply to open a store" : "طلب فتح متجر"}</Link></div></main>;

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}>S. SOUQ STYLE <small>{en ? "Store campaigns" : "مساحة العروض"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/workspace" className={styles.back}>{en ? <><ArrowLeft size={16}/> Workspace</> : <><ArrowRight size={16}/> مساحة العمل</>}</Link></div></header>
    <section className={styles.intro}><span>STORE CAMPAIGNS</span><h1>{en ? "Store offers and campaigns" : "عروض المتجر والحملات التسويقية"}</h1><p>{en ? "Create discounted offers, schedule each offer period, and pause or update offers according to your store permissions." : "أنشئ عروض الأسعار المخفضة، وحدد فترة سريان كل عرض، وأوقفه أو عدّل بياناته وفق الصلاحيات التي منحها صاحب المتجر."}</p></section>
    {access.length > 1 && <div className={styles.storePicker}><label>{en ? "Store" : "المتجر"}<select value={selectedAccess?.storeId || storeId} onChange={(e) => { setStoreId(e.target.value); resetForm(); refresh(e.target.value); }}>{access.map((item) => <option key={item.storeId} value={item.storeId}>{en ? (item.nameEn || item.nameAr) : item.nameAr}</option>)}</select></label></div>}
    {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}>{notice}</div>}
    {(canCreate || editingId && canEdit) && <section className={styles.panel}>
      <div className={styles.panelTitle}><BadgePercent/><div><h2>{editingId ? (en ? "Edit offer" : "تعديل العرض") : (en ? "Create a new offer" : "إنشاء عرض جديد")}</h2><p>{editingId ? (en ? "Update the offer details, price and validity period." : "تحديث بيانات العرض وسعره وفترة سريانه.") : (en ? "The offer price must be below the regular price of an approved product in your store." : "العرض يجب أن يكون أقل من السعر الأصلي لمنتج معتمد في متجرك.")}</p></div></div>
      <form className={styles.form} onSubmit={save}>
        {!editingId && <label>{en ? "Product" : "المنتج"}<select required value={productId} onChange={(e) => setProductId(e.target.value)}><option value="">{en ? "Choose a product" : "اختر المنتج"}</option>{products.map((product) => <option key={product.id} value={product.id}>{en ? (product.titleEn || product.titleAr) : product.titleAr} · {money(product.price)}</option>)}</select></label>}
        <label>{en ? "Offer title (Arabic)" : "عنوان العرض بالعربية"}<Input required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} placeholder="خصم نهاية الموسم"/></label>
        <label>{en ? "Offer title (English)" : "عنوان العرض بالإنجليزية"}<Input required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Season Sale"/></label>
        <label>{en ? "Offer price (YER)" : "سعر العرض (ريال يمني)"}<Input type="number" min="1" step="1" required value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} placeholder="12000"/></label>
        {selectedProduct && !editingId && <div className={styles.originalPrice}>{en ? "Regular price: " : "السعر الأصلي: "}{money(selectedProduct.price)}</div>}
        <label>{en ? "Description (Arabic)" : "الوصف بالعربية"}<Textarea rows={2} value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)}/></label>
        <label>{en ? "Description (English)" : "الوصف بالإنجليزية"}<Textarea rows={2} value={descriptionEn} onChange={(e) => setDescriptionEn(e.target.value)}/></label>
        <label>{en ? "Offer starts" : "بداية العرض"}<Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)}/></label>
        <label>{en ? "Offer ends" : "نهاية العرض"}<Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)}/></label>
        <div className={styles.formActions}><Button type="submit" disabled={busy || (!editingId && !products.length)}><Plus size={16}/>{busy ? (en ? "Saving…" : "جارٍ الحفظ…") : editingId ? (en ? "Save changes" : "حفظ التعديلات") : (en ? "Publish offer" : "نشر العرض")}</Button>{editingId && <Button type="button" variant="outline" onClick={resetForm}>{en ? "Cancel editing" : "إلغاء التعديل"}</Button>}</div>
      </form>
      {!products.length && !editingId && <p className={styles.helper}>{en ? "There are no approved products available for offers yet. Add a product and wait for approval first." : "لا توجد منتجات معتمدة قابلة لإنشاء عروض لها حالياً. أضف منتجاً وانتظر اعتماده أولاً."}</p>}
    </section>}
    <section className={styles.listPanel}><div className={styles.listHeader}><div><h2>{en ? `Offers for ${store?.nameEn || store?.nameAr || "this store"}` : `عروض ${store?.nameAr || "المتجر"}`}</h2><p>{offers.length} {en ? "offers in this store workspace" : "عرض في مساحة هذا المتجر"}</p></div><Button size="sm" variant="outline" onClick={() => refresh()} disabled={loading}><RefreshCw size={15}/> {en ? "Refresh" : "تحديث"}</Button></div>
      {offers.length ? offers.map((offer) => <article className={styles.offer} key={offer.id}><div className={styles.offerContent}><span className={offer.status === "active" ? styles.active : styles.paused}>{statusText(offer.status)}</span><h3>{en ? (offer.titleEn || offer.titleAr) : offer.titleAr}</h3><p>{en ? (offer.productTitleEn || offer.productTitleAr) : offer.productTitleAr}</p><div className={styles.price}><strong>{money(offer.offerPrice)}</strong><del>{money(offer.productPrice)}</del></div><small><CalendarClock size={13}/> {offer.endsAt ? (en ? `Ends ${new Date(offer.endsAt).toLocaleString("en-CA")}` : `ينتهي ${new Date(offer.endsAt).toLocaleString("ar-YE")}`) : (en ? "No end date" : "بدون تاريخ انتهاء")}</small></div><div className={styles.actions}>{canEdit && <Button size="sm" variant="outline" onClick={() => beginEdit(offer)} disabled={busy}><Edit3 size={14}/> {en ? "Edit" : "تعديل"}</Button>}{canEdit && <Button size="sm" variant="outline" onClick={() => toggleStatus(offer)} disabled={busy}>{offer.status === "active" ? <PauseCircle size={14}/> : <PlayCircle size={14}/>} {offer.status === "active" ? (en ? "Pause" : "إيقاف") : (en ? "Activate" : "تفعيل")}</Button>}{canDelete && <Button size="sm" variant="outline" onClick={() => remove(offer)} disabled={busy}><Trash2 size={14}/> {en ? "Delete" : "حذف"}</Button>}</div></article>) : <div className={styles.empty}>{en ? "No offers yet. Create the first offer for your approved products." : "لا توجد عروض بعد. ابدأ بإنشاء أول عرض للمنتجات المعتمدة."}</div>}
    </section>
    <footer className={styles.footer}>SOUQ STYLE · {store?.nameAr || (en ? "Offer management" : "إدارة العروض")}</footer>
  </main>;
}

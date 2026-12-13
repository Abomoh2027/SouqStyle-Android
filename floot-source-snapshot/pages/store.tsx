import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe2, MapPin, Package, Search, Store as StoreIcon } from "lucide-react";
import superjson from "superjson";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./store.module.css";

type StoreInfo = { id: string; nameAr: string; nameEn: string; descriptionAr: string | null; descriptionEn: string | null; logoUrl: string | null; bannerUrl: string | null; city: string | null; country: string; businessCategory: string | null };
type Product = { id: string; titleAr: string; titleEn: string; descriptionAr: string | null; price: string; currency: string; compareAtPrice: string | null; featured: boolean; categoryAr: string | null; imageUrl: string | null; stockUnits: number; variants: Array<{ id: string; sizeLabel: string | null; colorLabel: string | null; stockQuantity: number }> };

export default function PublicStorePage() {
  const { setLanguage, en } = useAppLanguage();
  const [params] = useSearchParams();
  const storeId = params.get("storeId") || "";
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    fetch(`/_api/marketplace/store-products?storeId=${encodeURIComponent(storeId)}&q=${encodeURIComponent(applied)}`).then(async (response) => {
      const payload = superjson.parse<{ store?: StoreInfo; products?: Product[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not open this store." : "تعذر فتح المتجر"));
      if (active) { setStore(payload.store || null); setProducts(payload.products || []); }
    }).catch((e) => { if (active) setError(e instanceof Error ? e.message : (en ? "Could not load the store page." : "تعذر تحميل صفحة المتجر")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [storeId, applied]);
  const totalUnits = products.reduce((sum, item) => sum + item.stockUnits, 0);
  const money = (value: string, currency: string) => `${Number(value).toLocaleString(en ? "en-US" : "ar-YE")} ${currency}`;
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/stores" className={styles.brand}><StoreIcon size={18}/> {en ? "Souq Style" : "سوق ستايل"} <small>{en ? "Store page" : "صفحة المتجر"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/stores" className={styles.back}>{en ? <><ArrowLeft size={15}/> Store directory</> : <><ArrowRight size={15}/> دليل المتاجر</>}</Link></div></header>
    {loading ? <div className={styles.empty}>{en ? "Loading store…" : "جارٍ تحميل المتجر…"}</div> : error || !store ? <div className={styles.empty}>{error || (en ? "This store is currently unavailable." : "المتجر غير متاح حالياً")}<Link to="/stores">{en ? "Back to store directory" : "العودة إلى دليل المتاجر"}</Link></div> : <>
      <section className={styles.hero}>
        {store.bannerUrl && <img className={styles.banner} src={store.bannerUrl} alt=""/>}
        <div className={styles.identity}>{store.logoUrl ? <img src={store.logoUrl} alt=""/> : <span><StoreIcon size={28}/></span>}<div><span>{en ? "Approved Souq Style store" : "متجر معتمد في سوق ستايل"}</span><h1>{en ? (store.nameEn || store.nameAr) : store.nameAr}</h1><strong>{en ? store.nameAr : store.nameEn}</strong><p>{[store.city, store.country, store.businessCategory].filter(Boolean).join(" · ")}</p></div></div>
        {(store.descriptionAr || store.descriptionEn) && <p className={styles.description}>{en ? (store.descriptionEn || store.descriptionAr) : (store.descriptionAr || store.descriptionEn)}</p>}
        <div className={styles.storeStats}><span><b>{products.length}</b> {en ? "listed products" : "منتج معروض"}</span><span><b>{totalUnits}</b> {en ? "units available" : "وحدة متاحة إجمالاً"}</span></div>
      </section>
      <section className={styles.products}>
        <div className={styles.heading}><div><span>STORE COLLECTION</span><h2>{en ? "Store products" : "منتجات المتجر"}</h2></div><form onSubmit={(e) => { e.preventDefault(); setApplied(query.trim()); }}><Search size={15}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={en ? "Search this store's products" : "ابحث في منتجات هذا المتجر"}/><button type="submit">{en ? "Search" : "بحث"}</button></form></div>
        {products.length ? <div className={styles.grid}>{products.map((item) => <article className={styles.card} key={item.id}>{item.imageUrl ? <img src={item.imageUrl} alt={en ? item.titleEn : item.titleAr}/> : <div className={styles.imageFallback}><Package size={28}/></div>}<div className={styles.cardBody}>{item.featured && <span className={styles.featured}>{en ? "Featured" : "منتج مميز"}</span>}<small>{item.categoryAr || (en ? "General" : "متنوع")}</small><h3>{en ? item.titleEn : item.titleAr}</h3><p>{en ? (item.descriptionAr || "") : item.titleEn}</p><div className={styles.price}><b>{money(item.price, item.currency)}</b>{item.compareAtPrice && <del>{money(item.compareAtPrice, item.currency)}</del>}</div><span className={styles.stock}>{item.stockUnits > 0 ? (en ? `${item.stockUnits} units available` : item.stockUnits + " وحدة متاحة") : (en ? "Currently unavailable" : "غير متوفر حالياً")}</span></div></article>)}</div> : <div className={styles.empty}>{en ? "No active products match your search in this store." : "لا توجد منتجات نشطة تطابق البحث في هذا المتجر."}</div>}
      </section>
    </>}
    <footer className={styles.footer}><Link to="/offers">{en ? "Offers" : "العروض"}</Link> · <Link to="/">{en ? "Home" : "الرئيسية"}</Link> · SOUQ STYLE</footer>
  </main>;
}

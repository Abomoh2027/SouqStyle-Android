import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe2, MapPin, Search, Store, Tag } from "lucide-react";
import superjson from "superjson";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./stores.module.css";

type StoreItem = { id: string; nameAr: string; nameEn: string; descriptionAr: string | null; logoUrl: string | null; bannerUrl: string | null; city: string | null; country: string; businessCategory: string | null; productCount: number; activeOfferCount: number };

export default function StoresPage() {
  const { setLanguage, en } = useAppLanguage();
  const [stores, setStores] = useState<StoreItem[]>([]);
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/_api/marketplace/stores?q=${encodeURIComponent(applied)}`).then(async (response) => {
      const payload = superjson.parse<{ stores: StoreItem[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load stores." : "تعذر تحميل المتاجر"));
      if (active) setStores(payload.stores || []);
    }).catch((e) => { if (active) setError(e instanceof Error ? e.message : (en ? "Could not load stores." : "تعذر تحميل المتاجر")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [applied]);
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/" className={styles.brand}><span>S.</span> SOUQ STYLE <small>{en ? "Store directory" : "دليل المتاجر"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/" className={styles.back}>{en ? <><ArrowLeft size={15}/> Marketplace</> : <><ArrowRight size={15}/> السوق الرئيسي</>}</Link></div></header>
    <section className={styles.hero}><span>DISCOVER INDEPENDENT STORES</span><h1>{en ? "Souq Style stores" : "متاجر سوق ستايل"}</h1><p>{en ? "Discover approved stores, explore their identity and collections, and browse products from each seller." : "اكتشف المتاجر المعتمدة، تعرّف على هويتها وتشكيلاتها، وتصفح المنتجات المتاحة من كل متجر."}</p>
      <form className={styles.search} onSubmit={(event) => { event.preventDefault(); setApplied(query.trim()); }}><Search size={18}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={en ? "Search by store, city or category…" : "ابحث باسم المتجر أو المدينة أو النشاط..."}/><button type="submit">{en ? "Search" : "بحث"}</button></form>
    </section>
    {error && <div className={styles.error}>{error}</div>}
    {loading ? <div className={styles.empty}>{en ? "Loading approved stores…" : "جارٍ تحميل المتاجر المعتمدة…"}</div> : stores.length ? <section className={styles.grid}>{stores.map((item) => <article className={styles.card} key={item.id}>
      <Link to={"/store?storeId=" + encodeURIComponent(item.id)} className={styles.cover}>{item.bannerUrl ? <img src={item.bannerUrl} alt=""/> : <div/>}<span className={styles.logo}>{item.logoUrl ? <img src={item.logoUrl} alt=""/> : <Store size={23}/>}</span></Link>
      <div className={styles.body}><h2><Link to={"/store?storeId=" + encodeURIComponent(item.id)}>{en ? (item.nameEn || item.nameAr) : item.nameAr}</Link></h2><strong>{en ? item.nameAr : item.nameEn}</strong>{item.descriptionAr && !en && <p>{item.descriptionAr}</p>}
        <div className={styles.meta}>{item.city && <span><MapPin size={13}/>{item.city} · {item.country}</span>}{item.businessCategory && <span>{item.businessCategory}</span>}</div>
        <div className={styles.metrics}><span><b>{item.productCount}</b> {en ? "products" : "منتج متاح"}</span><span><b>{item.activeOfferCount}</b> {en ? "active offers" : "عرض نشط"}</span></div>
        <Link className={styles.open} to={"/store?storeId=" + encodeURIComponent(item.id)}>{en ? "Visit store" : "زيارة المتجر"} {en ? <ArrowLeft size={15}/> : <ArrowRight size={15}/>}</Link>
      </div>
    </article>)}</section> : <div className={styles.empty}><Store size={32}/><h2>{en ? "No approved stores are visible yet" : "لا توجد متاجر معتمدة ظاهرة حالياً"}</h2><p>{en ? "Stores appear here after administrator review and activation." : "ستظهر هنا المتاجر التي اجتازت مراجعة الإدارة وتم تفعيلها."}</p><Link to="/seller">{en ? "Apply to open a store" : "قدّم طلب إنشاء متجر"}</Link></div>}
    <footer className={styles.footer}><Link to="/offers"><Tag size={14}/> {en ? "Active offers" : "العروض النشطة"}</Link> · SOUQ STYLE</footer>
  </main>;
}

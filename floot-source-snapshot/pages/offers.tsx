import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, BadgePercent, Clock3, Globe2, ShoppingBag } from "lucide-react";
import superjson from "superjson";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./offers.module.css";

type Offer = { id: string; titleAr: string; titleEn: string; descriptionAr: string | null; offerPrice: string; startsAt: Date | null; endsAt: Date | null; productId: string; productTitleAr: string; productTitleEn: string; productPrice: string; storeNameAr: string; imageUrl: string | null };

export default function OffersPage() {
  const { setLanguage, en } = useAppLanguage();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/_api/marketplace/offers").then(async (response) => {
      const payload = superjson.parse<{ offers: Offer[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load offers." : "تعذر تحميل العروض"));
      if (active) setOffers(payload.offers || []);
    }).catch((e) => { if (active) setError(e instanceof Error ? e.message : (en ? "Could not load offers." : "تعذر تحميل العروض")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const money = (value: string) => `${Number(value).toLocaleString(en ? "en-US" : "ar-YE")} ${en ? "YER" : "ريال"}`;
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/" className={styles.brand}><span>S.</span> SOUQ STYLE <small>{en ? "Marketplace offers" : "عروض السوق"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/" className={styles.back}>{en ? <><ArrowLeft size={16}/> Marketplace</> : <><ArrowRight size={16}/> السوق الرئيسي</>}</Link></div></header>
    <section className={styles.hero}><span>LIMITED TIME · FASHION OFFERS</span><h1>{en ? "Selected finds. Better prices." : "عروض مختارة.. بأسعار أجمل"}</h1><p>{en ? "Discover clothing, shoes, bags and accessories offers from approved Souq Style stores." : "اكتشف تخفيضات الملابس والأحذية والشنط والإكسسوارات من المتاجر المعتمدة في سوق ستايل."}</p><div className={styles.heroMark}><BadgePercent size={28}/><strong>{en ? "Store offers" : "عروض المتاجر"}</strong><small>{en ? "Automatically updated for each offer period" : "تتحدث تلقائياً حسب فترة العرض"}</small></div></section>
    {error && <div className={styles.error}>{error}</div>}
    {loading ? <div className={styles.empty}>{en ? "Loading offers…" : "جارٍ تحميل العروض…"}</div> : offers.length ? <section className={styles.grid}>{offers.map((offer) => <article className={styles.card} key={offer.id}>{offer.imageUrl ? <img src={offer.imageUrl} alt={en ? offer.productTitleEn : offer.productTitleAr}/> : <div className={styles.imageFallback}><ShoppingBag size={36}/></div>}<div className={styles.body}><small className={styles.store}>{offer.storeNameAr}</small><h2>{en ? offer.titleEn : offer.titleAr}</h2><p>{en ? offer.productTitleEn : offer.productTitleAr}</p>{!en && offer.descriptionAr && <p className={styles.description}>{offer.descriptionAr}</p>}{en && <p className={styles.description}>A special price on a selected product from this store.</p>}<div className={styles.price}><strong>{money(offer.offerPrice)}</strong><del>{money(offer.productPrice)}</del><span>{en ? "Save" : "خصم"} {Math.max(0, Math.round((1 - Number(offer.offerPrice) / Math.max(1, Number(offer.productPrice))) * 100))}%</span></div><div className={styles.ends}><Clock3 size={13}/>{offer.endsAt ? (en ? `Ends ${new Date(offer.endsAt).toLocaleDateString("en-CA")}` : `ينتهي ${new Date(offer.endsAt).toLocaleDateString("ar-YE")}`) : (en ? "No specified end date" : "عرض متاح دون موعد انتهاء محدد")}</div><Link to="/" className={styles.buy}>{en ? "Discover this product" : "اكتشف المنتج في المتجر"} {en ? <ArrowLeft size={14}/> : <ArrowRight size={14}/>}</Link></div></article>)}</section> : <div className={styles.empty}><BadgePercent size={32}/><h2>{en ? "No active offers right now" : "لا توجد عروض نشطة حالياً"}</h2><p>{en ? "Check back for new offers from Souq Style stores." : "تابع الصفحة للاطلاع على العروض الجديدة من متاجر سوق ستايل."}</p><Link to="/">{en ? "Browse all products" : "تصفح كل المنتجات"}</Link></div>}
    <footer className={styles.footer}><Link to="/workspace">{en ? "Workspace" : "مساحة العمل"}</Link> · SOUQ STYLE</footer>
  </main>;
}
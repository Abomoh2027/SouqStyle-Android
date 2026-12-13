import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe2, Heart, ShoppingBag, Trash2 } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { Button } from "../components/Button";
import { postToggleWishlist } from "../endpoints/wishlist/toggle_POST.schema";
import styles from "./favorites.module.css";

type Favorite = { id: string; titleAr: string; titleEn: string; price: string; currency: string; compareAtPrice: string | null; brand: string | null; storeNameAr: string; storeNameEn: string; imageUrl: string | null };

export default function FavoritesPage() {
  const { authState } = useAuth();
  const { setLanguage, en } = useAppLanguage();
  const [items, setItems] = useState<Favorite[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const refresh = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/_api/wishlist/my", { credentials: "include" });
      const payload = superjson.parse<{ items: Favorite[]; error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load saved items." : "تعذر تحميل المفضلة"));
      setItems(payload.items || []);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load saved items." : "تعذر تحميل المفضلة")); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (authState.type === "authenticated") refresh(); else if (authState.type === "unauthenticated") setLoading(false); }, [authState.type]);
  const remove = async (id: string) => {
    setBusyId(id); setError("");
    try { await postToggleWishlist({ productId: id }); setItems((current) => current.filter((item) => item.id !== id)); }
    catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not remove this item." : "تعذر حذف المنتج من المفضلة")); }
    finally { setBusyId(""); }
  };
  if (authState.type === "loading") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}>{en ? "Loading…" : "جارٍ التحميل…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}><Link to="/login">{en ? "Sign in to view your saved products" : "سجّل الدخول لعرض المنتجات المحفوظة"}</Link></div></main>;
  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}>S. SOUQ STYLE <small>{en ? "Saved items" : "المفضلة"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/workspace" className={styles.back}>{en ? <><ArrowLeft size={16}/> Workspace</> : <><ArrowRight size={16}/> مساحة العمل</>}</Link></div></header>
    <section className={styles.intro}><span>YOUR SAVED STYLE</span><h1>{en ? "Your saved items" : "قائمة المفضلة"}</h1><p>{en ? "Keep the products you love close and revisit their prices and availability." : "احتفظ بالمنتجات التي أعجبتك وتابع أسعارها وتوفرها في المتاجر."}</p></section>
    {error && <div className={styles.error}>{error}</div>}
    {loading ? <div className={styles.empty}>{en ? "Loading your saved items…" : "جارٍ تحميل المفضلة…"}</div> : items.length ? <section className={styles.grid}>{items.map((item) => <article className={styles.card} key={item.id}>{item.imageUrl ? <img src={item.imageUrl} alt={en ? item.titleEn : item.titleAr}/> : <div className={styles.imageFallback}><ShoppingBag size={30}/></div>}<div className={styles.details}><small>{en ? (item.storeNameEn || item.storeNameAr) : item.storeNameAr}</small><h2>{en ? item.titleEn : item.titleAr}</h2>{item.brand && <span>{item.brand}</span>}<div className={styles.price}><strong>{Number(item.price).toLocaleString(en ? "en-US" : "ar-YE")} {item.currency}</strong>{item.compareAtPrice && <del>{Number(item.compareAtPrice).toLocaleString(en ? "en-US" : "ar-YE")}</del>}</div><div className={styles.actions}><Link to="/">{en ? "Shop now" : "تسوق الآن"}</Link><Button size="sm" variant="outline" onClick={() => remove(item.id)} disabled={busyId === item.id}><Trash2 size={14}/> {en ? "Remove" : "إزالة"}</Button></div></div></article>)}</section> : <div className={styles.empty}><Heart size={30}/><h2>{en ? "Your saved list is empty" : "قائمة المفضلة فارغة"}</h2><p>{en ? "Save products you like while browsing the marketplace." : "احفظ المنتجات التي تعجبك أثناء تصفح السوق."}</p><Link to="/">{en ? "Discover products" : "اكتشف المنتجات"}</Link></div>}
    <footer className={styles.footer}>SOUQ STYLE · {en ? "Your saved products" : "منتجاتك المحفوظة"}</footer>
  </main>;
}

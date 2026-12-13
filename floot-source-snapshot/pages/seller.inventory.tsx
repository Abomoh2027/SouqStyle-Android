import React, { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Boxes, Globe2, History, PackageCheck, RefreshCw, ShieldCheck, TrendingDown } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { postAdjustStock } from "../endpoints/seller/adjust-stock_POST.schema";
import styles from "./seller-inventory.module.css";

type StoreChoice = { id: string; nameAr: string; nameEn: string };
type Variant = { variantId: string; sku: string | null; sizeLabel: string | null; colorLabel: string | null; stockQuantity: number; isActive: boolean; productId: string; titleAr: string; titleEn: string; price: string; status: string; imageUrl: string | null };
type Movement = { id: string; movementType: string; quantityChange: number; beforeQuantity: number; afterQuantity: number; note: string | null; createdAt: Date; productId: string; variantId: string };
type InventoryData = { storeId: string; stores: StoreChoice[]; variants: Variant[]; movements: Movement[]; canAdjust: boolean; truncated?: boolean };

function InventoryContent() {
  const { setLanguage, en } = useAppLanguage();
  const [data, setData] = useState<InventoryData | null>(null);
  const [storeId, setStoreId] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [variantId, setVariantId] = useState("");
  const [movementType, setMovementType] = useState<"restock" | "adjustment" | "damage" | "return">("restock");
  const [quantityChange, setQuantityChange] = useState("1");
  const [note, setNote] = useState("");

  const load = async (targetStore = storeId) => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ filter, q: search });
      if (targetStore) params.set("storeId", targetStore);
      const response = await fetch(`/_api/seller/inventory?${params.toString()}`, { credentials: "include" });
      const payload = superjson.parse<InventoryData & { error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load inventory." : "تعذر تحميل المخزون"));
      setData(payload);
      if (!targetStore && payload.storeId) setStoreId(payload.storeId);
      if (payload.variants.length && !payload.variants.some((v) => v.variantId === variantId)) setVariantId(payload.variants[0].variantId);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load inventory." : "تعذر تحميل المخزون")); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(storeId); }, [storeId, filter]);
  const units = data?.variants.reduce((sum, item) => sum + item.stockQuantity, 0) || 0;
  const low = data?.variants.filter((item) => item.stockQuantity > 0 && item.stockQuantity <= 5).length || 0;
  const out = data?.variants.filter((item) => item.stockQuantity === 0).length || 0;
  const number = (value: number) => value.toLocaleString(en ? "en-US" : "ar-YE");
  const movementName = (value: string) => ({
    restock: en ? "Restock" : "إضافة مخزون",
    adjustment: en ? "Stock adjustment" : "تسوية جرد",
    damage: en ? "Damaged / missing" : "تالف / مفقود",
    return: en ? "Return to stock" : "مرتجع للمخزون",
  }[value] || value);

  const saveAdjustment = async (event: React.FormEvent) => {
    event.preventDefault();
    const delta = Number(quantityChange);
    if (!variantId || !Number.isInteger(delta) || delta === 0) {
      setError(en ? "Choose a product variant and enter a non-zero whole number." : "حدد خيار المنتج وكمية صحيحة غير صفرية.");
      return;
    }
    if ((movementType === "restock" || movementType === "return") && delta < 0) {
      setError(en ? "Restock and returns must use a positive quantity." : "الإضافة والمرتجع للمخزون يجب أن تكون كميتهما موجبة.");
      return;
    }
    if (movementType === "damage" && delta > 0) {
      setError(en ? "Damaged or missing stock must use a negative quantity." : "كمية التالف أو المفقود يجب أن تكون سالبة.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      await postAdjustStock({ variantId, quantityChange: delta, movementType, note });
      setNotice(en ? "Stock balance updated and the movement was recorded." : "تم تعديل الرصيد وتسجيل الحركة في سجل المخزون.");
      setQuantityChange("1"); setNote("");
      await load(storeId);
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not save the stock movement." : "تعذر حفظ حركة المخزون")); }
    finally { setBusy(false); }
  };

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/workspace" className={styles.brand}><Boxes size={19}/> {en ? "Souq Style" : "سوق ستايل"} <small>{en ? "Inventory" : "إدارة المخزون"}</small></Link><div className={styles.headerActions}><button className={styles.back} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button><Link to="/workspace" className={styles.back}>{en ? <><ArrowLeft size={15}/> Workspace</> : <><ArrowRight size={15}/> مساحة العمل</>}</Link></div></header>
    <section className={styles.intro}><span>INVENTORY CONTROL</span><h1>{en ? "Inventory review and adjustments" : "جرد وتسوية المخزون"}</h1><p>{en ? "Track stock by size and color, identify low and out-of-stock variants, and record every restock, adjustment or damaged item with a reason." : "تابع رصيد كل مقاس ولون، راقب المنتجات منخفضة المخزون أو النافدة، وسجّل كل إضافة أو تسوية أو تالف مع سببها."}</p></section>
    {data?.stores.length ? <section className={styles.storeSelect}><label>{en ? "Store" : "المتجر"}<select value={storeId} onChange={(e) => setStoreId(e.target.value)}>{data.stores.map((store) => <option key={store.id} value={store.id}>{en ? (store.nameEn || store.nameAr) : store.nameAr}</option>)}</select></label><button onClick={() => load(storeId)} disabled={loading}><RefreshCw size={15}/> {en ? "Refresh" : "تحديث"}</button></section> : null}
    {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}>{notice}</div>}
    <section className={styles.stats}>
      <article><PackageCheck/><b>{data?.variants.length ?? "—"}</b><span>{en ? "Product variants" : "خيارات المنتجات"}</span></article>
      <article><Boxes/><b>{number(units)}</b><span>{en ? "Total units" : "إجمالي الوحدات"}</span></article>
      <article><TrendingDown/><b>{low}</b><span>{en ? "Low stock (1–5)" : "مخزون منخفض (1–5)"}</span></article>
      <article><ShieldCheck/><b>{out}</b><span>{en ? "Out of stock" : "خيارات نافدة"}</span></article>
    </section>
    <section className={styles.panel}>
      <div className={styles.panelHeader}><div><h2>{en ? "Inventory balances" : "تفاصيل رصيد المخزون"}</h2><p>{en ? "Stock for each size and color variant, not only the product total." : "المخزون لكل مقاس ولون، وليس إجمالي المنتج فقط."}</p></div><div className={styles.filters}><input value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") load(storeId); }} placeholder={en ? "Search product or SKU" : "بحث عن منتج أو SKU"}/><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">{en ? "All stock" : "كل الكميات"}</option><option value="low">{en ? "Low (1–5)" : "منخفض (1–5)"}</option><option value="out">{en ? "Out (0)" : "نافد (0)"}</option></select></div></div>
      {loading ? <div className={styles.empty}>{en ? "Loading inventory…" : "جارٍ تحميل السجلات…"}</div> : data?.variants.length ? <div className={styles.tableWrap}><table><thead><tr><th>{en ? "Product" : "المنتج"}</th><th>{en ? "Size / color" : "المقاس / اللون"}</th><th>SKU</th><th>{en ? "Status" : "الحالة"}</th><th>{en ? "Balance" : "الرصيد"}</th></tr></thead><tbody>{data.variants.map((item) => <tr key={item.variantId} onClick={() => setVariantId(item.variantId)} className={variantId === item.variantId ? styles.selected : ""}><td><div className={styles.productCell}>{item.imageUrl ? <img src={item.imageUrl} alt=""/> : <span><Boxes size={16}/></span>}<div><b>{en ? item.titleEn : item.titleAr}</b><small>{en ? item.titleAr : item.titleEn}</small></div></div></td><td>{item.sizeLabel || (en ? "One size" : "مقاس موحد")} / {item.colorLabel || (en ? "Standard color" : "لون موحد")}</td><td>{item.sku || "—"}</td><td><span className={styles.productStatus}>{item.status === "active" ? (en ? "Active" : "نشط") : item.status}</span></td><td><b className={item.stockQuantity === 0 ? styles.out : item.stockQuantity <= 5 ? styles.low : styles.normal}>{number(item.stockQuantity)}</b></td></tr>)}</tbody></table></div> : <div className={styles.empty}>{en ? "No matching inventory variants." : "لا توجد خيارات مخزون مطابقة."}</div>}
      {data?.truncated && <p className={styles.note}>{en ? "The first 500 variants are shown. Use search to narrow the results." : "تم عرض أول 500 خيار؛ استخدم البحث لتضييق النتائج."}</p>}
    </section>
    {data?.canAdjust && <section className={styles.panel}>
      <div className={styles.panelHeader}><div><h2>{en ? "Record an inventory movement" : "تسجيل حركة مخزون"}</h2><p>{en ? "Adjustments run in a single transaction, validate the balance and prevent negative stock." : "تُنفّذ التسوية في معاملة واحدة مع التحقق من الرصيد ومنع السالب."}</p></div></div>
      <form className={styles.adjustForm} onSubmit={saveAdjustment}>
        <label>{en ? "Product variant" : "خيار المنتج"}<select required value={variantId} onChange={(e) => setVariantId(e.target.value)}>{data.variants.map((item) => <option key={item.variantId} value={item.variantId}>{en ? item.titleEn : item.titleAr} · {item.sizeLabel || (en ? "One size" : "مقاس موحد")} · {item.colorLabel || (en ? "Standard color" : "لون موحد")} · {en ? "Stock" : "الرصيد"} {item.stockQuantity}</option>)}</select></label>
        <label>{en ? "Movement type" : "نوع الحركة"}<select value={movementType} onChange={(e) => setMovementType(e.target.value as typeof movementType)}><option value="restock">{en ? "Restock" : "إضافة مخزون"}</option><option value="adjustment">{en ? "Stock adjustment (+ or −)" : "تسوية جرد (+ أو -)"}</option><option value="damage">{en ? "Damaged / missing" : "تالف / مفقود"}</option><option value="return">{en ? "Return to stock" : "مرتجع للمخزون"}</option></select></label>
        <label>{en ? "Quantity change (+ / −)" : "تغير الكمية (+ / -)"}<input type="number" step="1" value={quantityChange} onChange={(e) => setQuantityChange(e.target.value)} required/></label>
        <label className={styles.noteField}>{en ? "Reason / note" : "سبب الحركة / ملاحظة"}<input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={en ? "For example: new stock received or count discrepancy" : "مثال: استلام دفعة جديدة أو فرق جرد"}/></label>
        <button type="submit" disabled={busy || !data.variants.length}>{busy ? (en ? "Saving…" : "جارٍ الحفظ…") : (en ? "Save stock movement" : "حفظ حركة المخزون")}</button>
      </form>
    </section>}
    <section className={styles.panel}>
      <div className={styles.panelHeader}><div><h2><History size={18}/> {en ? "Recent movements" : "سجل آخر الحركات"}</h2><p>{en ? "The latest 50 movements recorded for this store." : "أحدث 50 حركة مسجلة لهذا المتجر."}</p></div></div>
      {data?.movements.length ? <div className={styles.history}>{data.movements.map((movement) => <article key={movement.id}><div><b>{movementName(movement.movementType)}</b><small>{movement.note || (en ? "No note" : "بدون ملاحظة")}</small></div><strong data-negative={movement.quantityChange < 0}>{movement.quantityChange > 0 ? "+" : ""}{movement.quantityChange}</strong><span>{movement.beforeQuantity} ← {movement.afterQuantity}</span><time>{new Date(movement.createdAt).toLocaleString(en ? "en-CA" : "ar-YE")}</time></article>)}</div> : <div className={styles.empty}>{en ? "No stock movements have been recorded yet." : "لا توجد حركات مسجلة بعد."}</div>}
    </section>
    <footer className={styles.footer}>SOUQ STYLE · {en ? "Auditable inventory history" : "سجل مخزون قابل للتدقيق"}</footer>
  </main>;
}

export default function SellerInventoryPage() {
  const { authState } = useAuth();
  const { en } = useAppLanguage();
  if (authState.type === "loading") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.empty}>{en ? "Checking your account…" : "جارٍ التحقق من الحساب…"}</div></main>;
  if (authState.type === "unauthenticated") return <Navigate to="/login" replace/>;
  return <InventoryContent/>;
}

import React, { useEffect, useMemo, useState } from "react";
import { BadgePercent, ChevronDown, Heart, Menu, Search, ShoppingBag, Sparkles, Star, Store, Truck, UserRound, X, ArrowUpRight, SlidersHorizontal } from "lucide-react";
import { Button } from "../components/Button";
import { Badge } from "../components/Badge";
import { getCatalog } from "../endpoints/marketplace/catalog_GET.schema";
import { useAuth } from "../helpers/useAuth";
import { postToggleWishlist } from "../endpoints/wishlist/toggle_POST.schema";
import { useAppLanguage } from "../helpers/useAppLanguage";
import superjson from "superjson";
import styles from "./_index.module.css";

type ProductVariant = { id: string; sizeLabel: string | null; colorLabel: string | null; colorHex: string | null; stockQuantity: number };
type Product = {
  id: string | number;
  titleAr: string;
  titleEn: string;
  category: string;
  categoryAr: string;
  price: number;
  oldPrice?: number;
  rating: number;
  storeAr: string;
  storeEn: string;
  image: string;
  tag?: string;
  tagAr?: string;
  sizes: string[];
  colors: string[];
  variants?: ProductVariant[];
};
type CartLine = { productId: string | number; variantId?: string; titleAr: string; titleEn: string; price: number; storeAr: string; storeEn: string; size: string; color: string; quantity: number };

const sampleProducts: Product[] = [
  { id: 1, titleAr: "فستان كتان بقصة انسيابية", titleEn: "Flowing Linen Dress", category: "Women", categoryAr: "نسائي", price: 18500, oldPrice: 22000, rating: 4.9, storeAr: "دار لينا", storeEn: "Lina Studio", image: "https://images.unsplash.com/photo-1539008835657-9e8e9680c956?auto=format&fit=crop&w=900&q=85", tag: "BEST SELLER", tagAr: "الأكثر مبيعًا", sizes: ["S", "M", "L", "XL"], colors: ["#d9c6b4", "#1f2521", "#8f4f54"] },
  { id: 2, titleAr: "قميص قطني بتفاصيل ناعمة", titleEn: "Essential Cotton Shirt", category: "Men", categoryAr: "رجالي", price: 12500, rating: 4.8, storeAr: "أطلس للموضة", storeEn: "Atlas Wear", image: "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=85", sizes: ["S", "M", "L", "XL"], colors: ["#f4efe8", "#abb3ba", "#30343b"] },
  { id: 3, titleAr: "حقيبة يومية من الجلد الطبيعي", titleEn: "Everyday Leather Bag", category: "Accessories", categoryAr: "إكسسوارات", price: 24000, oldPrice: 28500, rating: 5.0, storeAr: "تفاصيل", storeEn: "Details", image: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=900&q=85", tag: "NEW", tagAr: "جديد", sizes: ["One Size"], colors: ["#8d5c40", "#252321"] },
  { id: 4, titleAr: "طقم أطفال قطني مريح", titleEn: "Soft Cotton Kids Set", category: "Kids", categoryAr: "أطفال", price: 9900, rating: 4.7, storeAr: "صغيري", storeEn: "Sughayri", image: "https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?auto=format&fit=crop&w=900&q=85", sizes: ["2Y", "4Y", "6Y", "8Y"], colors: ["#e7d4c1", "#8f9b89"] },
  { id: 5, titleAr: "جاكيت يومي بخامة فاخرة", titleEn: "Modern Everyday Jacket", category: "Men", categoryAr: "رجالي", price: 29500, rating: 4.9, storeAr: "أطلس للموضة", storeEn: "Atlas Wear", image: "https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=900&q=85", sizes: ["M", "L", "XL"], colors: ["#242424", "#b6a38f"] },
  { id: 6, titleAr: "عباءة عصرية بتطريز هادئ", titleEn: "Contemporary Abaya", category: "Women", categoryAr: "نسائي", price: 32000, rating: 4.9, storeAr: "دار لينا", storeEn: "Lina Studio", image: "https://images.unsplash.com/photo-1585487000160-6ebcfceb0d03?auto=format&fit=crop&w=900&q=85", tag: "LIMITED", tagAr: "كمية محدودة", sizes: ["M", "L", "XL"], colors: ["#191919", "#6e5650"] },
  { id: 7, titleAr: "حذاء رياضي بتصميم بسيط", titleEn: "Minimal Everyday Sneakers", category: "Shoes", categoryAr: "أحذية", price: 21500, oldPrice: 25000, rating: 4.8, storeAr: "خطوة", storeEn: "Khatwa", image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=85", sizes: ["39", "40", "41", "42", "43"], colors: ["#cf4b46", "#f1eee8"] },
  { id: 8, titleAr: "بلوزة ناعمة بتصميم كلاسيكي", titleEn: "Soft Classic Blouse", category: "Women", categoryAr: "نسائي", price: 14500, rating: 4.6, storeAr: "لمسة", storeEn: "Lamsa", image: "https://images.unsplash.com/photo-1566206091558-7f218b696731?auto=format&fit=crop&w=900&q=85", sizes: ["S", "M", "L"], colors: ["#e8d7cc", "#d5d6cc", "#272524"] },
];

const categoryOptions = [
  { id: "All", ar: "الكل", en: "All", icon: "✦" },
  { id: "Women", ar: "نساء", en: "Women", icon: "◒" },
  { id: "Men", ar: "رجال", en: "Men", icon: "◍" },
  { id: "Kids", ar: "أطفال", en: "Kids", icon: "♡" },
  { id: "Shoes", ar: "أحذية", en: "Shoes", icon: "⌁" },
  { id: "Accessories", ar: "حقائب وإكسسوارات", en: "Accessories", icon: "◇" },
];

const money = (value: number, en: boolean) => `${new Intl.NumberFormat(en ? "en-US" : "ar-YE").format(value)} ${en ? "YER" : "ر.ي"}`;

export default function HomePage() {
  const { authState } = useAuth();
  const { language, setLanguage, en } = useAppLanguage();
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchText, setSearchText] = useState("");
  const [favorites, setFavorites] = useState<Array<string | number>>([]);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [sortMode, setSortMode] = useState<"featured" | "price-asc" | "price-desc" | "rating">("featured");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [liveProducts, setLiveProducts] = useState<Product[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [sellerModal, setSellerModal] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  useEffect(() => {
    getCatalog().then(({ products }) => {
      const categoryMap: Record<string, string> = { women: "Women", men: "Men", kids: "Kids", shoes: "Shoes", accessories: "Accessories" };
      setLiveProducts(products.filter((p) => p.image).map((p) => ({
        id: p.id, titleAr: p.titleAr, titleEn: p.titleEn,
        category: categoryMap[p.category.toLowerCase()] || "All", categoryAr: p.categoryAr,
        price: p.price, oldPrice: p.oldPrice ?? undefined, rating: p.rating,
        storeAr: p.storeAr, storeEn: p.storeEn, image: p.image,
        sizes: p.sizes, colors: p.colors.map((c) => c.hex || c.label), variants: p.variants,
      })));
    }).catch((error) => console.error("Catalog loading failed:", error)).finally(() => setCatalogLoaded(true));
  }, []);
  useEffect(() => {
    if (authState.type !== "authenticated") return;
    let active = true;
    fetch("/_api/wishlist/my", { credentials: "include" }).then(async (response) => {
      if (!response.ok) return;
      const payload = superjson.parse<{ items: Array<{ id: string }> }>(await response.text());
      if (active) setFavorites(payload.items.map((item) => item.id));
    }).catch((error) => console.warn("Saved account items could not be loaded:", error));
    return () => { active = false; };
  }, [authState.type]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("souq-style-cart");
      const savedFavorites = localStorage.getItem("souq-style-favorites");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setCart(parsed.filter((line) => line && line.productId != null && Number.isFinite(Number(line.quantity)) && Number(line.quantity) > 0));
      }
      if (savedFavorites) {
        const parsed = JSON.parse(savedFavorites);
        if (Array.isArray(parsed)) setFavorites(parsed.filter((id) => typeof id === "string" || typeof id === "number"));
      }
    } catch (error) { console.warn("Saved preferences could not be restored", error); }
  }, []);
  useEffect(() => {
    try { localStorage.setItem("souq-style-cart", JSON.stringify(cart)); }
    catch (error) { console.warn("Cart save failed", error); }
  }, [cart]);
  useEffect(() => {
    try {
      localStorage.setItem("souq-style-favorites", JSON.stringify(favorites));
    } catch (error) { console.warn("Shopping preferences could not be saved", error); }
  }, [favorites, language]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("[data-souq-search]")?.focus();
      }
      if (event.key === "Escape") { setActiveProduct(null); setFavoritesOpen(false); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const displayProducts = liveProducts.length > 0 ? liveProducts : sampleProducts;
  const isPreviewCatalog = liveProducts.length === 0;

  const visibleProducts = useMemo(() => {
    const filtered = displayProducts.filter((product) => {
      const categoryMatch = activeCategory === "All" || product.category === activeCategory;
      const q = searchText.trim().toLowerCase();
      const searchMatch = !q || product.titleAr.toLowerCase().includes(q) || product.titleEn.toLowerCase().includes(q) || product.storeAr.toLowerCase().includes(q) || product.storeEn.toLowerCase().includes(q);
      return categoryMatch && searchMatch;
    });
    if (sortMode === "price-asc") filtered.sort((a, b) => a.price - b.price);
    if (sortMode === "price-desc") filtered.sort((a, b) => b.price - a.price);
    if (sortMode === "rating") filtered.sort((a, b) => b.rating - a.rating);
    return filtered;
  }, [activeCategory, searchText, displayProducts, sortMode]);

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const liveCartCount = cart.filter((line) => typeof line.productId === "string" && Boolean(line.variantId)).length;
  const cartTotal = cart.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const changeCartQuantity = (index: number, delta: number) => setCart((current) => current.flatMap((line, lineIndex) => {
    if (lineIndex !== index) return [line];
    const next = line.quantity + delta;
    return next > 0 ? [{ ...line, quantity: Math.min(20, next) }] : [];
  }));
  const removeCartLine = (index: number) => setCart((current) => current.filter((_, lineIndex) => lineIndex !== index));

  const openProduct = (product: Product) => {
    setActiveProduct(product);
    setSelectedSize(product.variants?.[0]?.sizeLabel || product.sizes[0] || "");
    setSelectedColor(product.variants?.[0]?.colorLabel || product.variants?.[0]?.colorHex || product.colors[0] || "");
  };

  const toggleFavorite = async (id: string | number) => {
    if (typeof id === "string") {
      if (authState.type !== "authenticated") { window.location.href = "/login"; return; }
      try {
        const result = await postToggleWishlist({ productId: id });
        setFavorites((current) => result.saved ? [...current.filter((item) => item !== id), id] : current.filter((item) => item !== id));
      } catch (error) { console.error("Could not update saved product:", error); }
      return;
    }
    setFavorites((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  };
  const addToCart = (product: Product) => {
    const variant = product.variants?.find((v) => (v.sizeLabel || "") === selectedSize && (v.colorLabel || v.colorHex || "") === selectedColor);
    if (typeof product.id === "string" && !variant) return;
    setCart((current) => {
      const existing = current.find((line) => line.productId === product.id && line.variantId === variant?.id);
      if (existing) return current.map((line) => line === existing ? { ...line, quantity: Math.min(20, line.quantity + 1) } : line);
      return [...current, { productId: product.id, variantId: variant?.id, titleAr: product.titleAr, titleEn: product.titleEn, price: product.price, storeAr: product.storeAr, storeEn: product.storeEn, size: selectedSize, color: selectedColor, quantity: 1 }];
    });
    setActiveProduct(null);
    setSelectedSize("");
    setSelectedColor("");
  };

  return (
    <div className={styles.app} dir={en ? "ltr" : "rtl"}>
      <div className={styles.announcement}>
        <span><Sparkles size={14} /> {en ? "A little more style, a little less effort" : "أناقة أقرب إليك.. واكتشافات تستحق التجربة"}</span>
        <a href="/offers" className={styles.announcementLink}>{en ? "Discover the edit" : "اكتشفوا العروض"} <ArrowUpRight size={13} /></a>
      </div>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Button variant="ghost" size="icon" className={styles.mobileMenu} onClick={() => setMobileMenu(!mobileMenu)} aria-label="Menu"><Menu size={21} /></Button>
          <a href="#top" className={styles.brand} aria-label="Souq Style home">
            <span className={styles.brandMark}>S<span>.</span></span>
            <span className={styles.brandText}>SOUQ <b>STYLE</b><small>{en ? "THE FASHION MARKETPLACE" : "سوق الأزياء المختار"}</small></span>
          </a>
          <nav className={`${styles.nav} ${mobileMenu ? styles.navOpen : ""}`}>
            <a href="#new" onClick={() => setMobileMenu(false)}>{en ? "New arrivals" : "وصل حديثًا"}</a>
            <a href="#categories" onClick={() => setMobileMenu(false)}>{en ? "Categories" : "التصنيفات"}</a>
            <a href="/stores" onClick={() => setMobileMenu(false)}>{en ? "Our stores" : "المتاجر"}</a>
            <a href="/offers" onClick={() => setMobileMenu(false)}>{en ? "Offers" : "العروض"}</a>
            <a href="#story" onClick={() => setMobileMenu(false)}>{en ? "Our story" : "قصتنا"}</a>
          </nav>
          <div className={styles.headerActions}>
            <button className={styles.languageButton} onClick={() => setLanguage(en ? "ar" : "en")}><span>文</span>{en ? "العربية" : "EN"}</button>
            <a className={styles.iconButton} href="/account" aria-label="Account" title={en ? "Account" : "حسابي"}><UserRound size={19} /></a>
            <button className={styles.iconButton} onClick={() => setFavoritesOpen(true)} aria-label={en ? "Open saved items" : "فتح المفضلة"} title={en ? "Saved items" : "المفضلة"} aria-expanded={favoritesOpen}><Heart size={19} /><i>{favorites.length || ""}</i></button>
            <button className={styles.iconButton} onClick={() => setActiveProduct({ ...sampleProducts[0], id: -1, titleAr: "سلة التسوق", titleEn: "Shopping bag" })} aria-label={en ? "Open shopping bag" : "فتح سلة التسوق"} title={en ? "Shopping bag" : "سلة التسوق"}><ShoppingBag size={19} /><i>{cartCount || ""}</i></button>
          </div>
        </div>
      </header>

      <main id="top">
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <div className={styles.eyebrow}><span /> {en ? "CURATED FOR EVERYDAY" : "اختيارات منتقاة لكل يوم"}</div>
            <h1>{en ? <>Find your<br /><em>own kind</em> of style.</> : <>أسلوبك..<br /><em>على طريقتك.</em></>}</h1>
            <p>{en ? "A marketplace of independent fashion stores, unique pieces and thoughtful details — all in one place." : "مساحة تجمع متاجر الأزياء المستقلة، والقطع المختلفة، والتفاصيل التي تشبهك.. كل ذلك في مكان واحد."}</p>
            <div className={styles.heroButtons}>
              <Button size="lg" onClick={() => document.getElementById("new")?.scrollIntoView({ behavior: "smooth" })}>{en ? "Explore the collection" : "اكتشف التشكيلة"}<ArrowUpRight size={17} /></Button>
              <a className={styles.textButton} href="/seller">{en ? "Become a seller" : "ابدأ البيع معنا"}<span>↗</span></a>
            </div>
            <div className={styles.heroMeta}><span><b>01</b> {en ? "A world of local finds" : "اكتشافات من حولك"}</span><span><b>02</b> {en ? "Stores with their own stories" : "متاجر لكل منها حكاية"}</span></div>
          </div>
          <div className={styles.heroVisual}>
            <img className={styles.heroImage} src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1500&q=90" alt="Fashion editorial collection" />
            <div className={styles.heroImageShade} />
            <div className={styles.heroStamp}><span>THE</span><b>STYLE<br />EDIT</b><small>NO. 01 / 2026</small></div>
            <div className={styles.heroCaption}><span>{en ? "A season of your own" : "موسم يشبهك"}</span><span>01 / 04</span></div>
          </div>
          <div className={styles.heroSideNote}>{en ? "STYLE IS PERSONAL · STYLE IS SHARED" : "الأناقة شخصية.. والأجمل حين نتشاركها"}</div>
        </section>

        <section className={styles.benefits}>
          <div><Truck size={19} /><span><b>{en ? "Delivery that comes to you" : "توصيل حتى بابك"}</b><small>{en ? "Across selected cities" : "إلى مدن ومناطق مختارة"}</small></span></div>
          <div><Store size={19} /><span><b>{en ? "Independent local stores" : "متاجر محلية مستقلة"}</b><small>{en ? "Discover unique sellers" : "اكتشف بائعين مميزين"}</small></span></div>
          <div><BadgePercent size={19} /><span><b>{en ? "Fresh finds & offers" : "عروض واكتشافات جديدة"}</b><small>{en ? "Something for every style" : "خيارات تناسب كل الأذواق"}</small></span></div>
        </section>

        <section id="categories" className={styles.section}>
          <div className={styles.sectionHeading}>
            <div><div className={styles.eyebrow}>{en ? "EXPLORE YOUR WAY" : "تسوّق على ذوقك"}</div><h2>{en ? "A world of style" : "عالم من الاختيارات"}</h2></div>
            <span className={styles.sectionNote}>{en ? "Find the pieces that feel like you." : "اكتشف القطع الأقرب إلى أسلوبك."}</span>
          </div>
          <div className={styles.categoryList}>
            {categoryOptions.map((category) => <button key={category.id} className={`${styles.categoryPill} ${activeCategory === category.id ? styles.categoryActive : ""}`} onClick={() => setActiveCategory(category.id)}><span>{category.icon}</span>{en ? category.en : category.ar}</button>)}
          </div>
        </section>

        <section id="new" className={`${styles.section} ${styles.productsSection}`}>
          <div className={styles.sectionHeading}>
            <div><div className={styles.eyebrow}>{en ? "FRESH FROM OUR STORES" : "من أحدث اختيارات متاجرنا"}</div><h2>{en ? "Just arrived" : "وصل حديثًا"}</h2>{catalogLoaded && isPreviewCatalog && <span className={styles.previewFlag}>{en ? "Preview collection · live products appear after seller approval" : "تشكيلة تجريبية للمعاينة · تظهر المنتجات الحقيقية بعد اعتماد البائعين"}</span>}</div>
            <a href="#new" className={styles.viewAll}>{en ? "View all products" : "عرض جميع المنتجات"} <ArrowUpRight size={16} /></a>
          </div>
          <div className={styles.productToolbar}>
            <div className={styles.searchBox}><Search size={18} /><input data-souq-search value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder={en ? "Search pieces, stores..." : "ابحث عن قطعة أو متجر..."} aria-label={en ? "Search products and stores" : "البحث عن المنتجات والمتاجر"} /><kbd>⌘ K</kbd></div>
            <button className={styles.filterButton} onClick={() => document.getElementById("categories")?.scrollIntoView({ behavior: "smooth" })}><SlidersHorizontal size={16} />{en ? "Categories" : "التصنيفات"}<ChevronDown size={15} /></button>
            <select className={styles.sortSelect} value={sortMode} onChange={(event) => setSortMode(event.target.value as typeof sortMode)} aria-label={en ? "Sort products" : "ترتيب المنتجات"}>
              <option value="featured">{en ? "Featured" : "المميزة"}</option>
              <option value="price-asc">{en ? "Price: low to high" : "السعر: الأقل أولاً"}</option>
              <option value="price-desc">{en ? "Price: high to low" : "السعر: الأعلى أولاً"}</option>
              <option value="rating">{en ? "Top rated" : "الأعلى تقييماً"}</option>
            </select>
            <span className={styles.resultCount}>{en ? `${visibleProducts.length} pieces` : `${visibleProducts.length} منتجات`}</span>
          </div>
          <div className={styles.productGrid}>
            {visibleProducts.map((product) => <article className={styles.productCard} key={product.id}>
              <button className={styles.productImageButton} onClick={() => openProduct(product)} aria-label={en ? `View ${product.titleEn}` : `عرض ${product.titleAr}`}>
                <img src={product.image} alt={en ? product.titleEn : product.titleAr} loading="lazy" />
                {product.tag && <span className={styles.productTag}>{en ? product.tag : product.tagAr}</span>}
              </button>
              <button className={`${styles.favoriteButton} ${favorites.includes(product.id) ? styles.isFavorite : ""}`} onClick={() => toggleFavorite(product.id)} aria-label={en ? "Save to favorites" : "إضافة للمفضلة"}><Heart size={17} fill={favorites.includes(product.id) ? "currentColor" : "none"} /></button>
              <div className={styles.productInfo}>
                <div className={styles.productMeta}><span>{en ? product.category : product.categoryAr}</span><span>{product.rating > 0 ? <><Star size={12} fill="currentColor" /> {product.rating.toFixed(1)}</> : (en ? "New" : "جديد")}</span></div>
                <button className={styles.productTitle} onClick={() => openProduct(product)}>{en ? product.titleEn : product.titleAr}</button>
                <div className={styles.productStore}>{en ? product.storeEn : product.storeAr}</div>
                <div className={styles.productPrice}><b>{money(product.price, en)}</b>{product.oldPrice && <del>{money(product.oldPrice, en)}</del>}</div>
              </div>
            </article>)}
          </div>
          {visibleProducts.length === 0 && <div className={styles.emptyState}>{en ? "No pieces found. Try a different search." : "لم نعثر على نتائج. جرّب البحث بكلمات أخرى."}</div>}
          <div className={styles.centerAction}><Button variant="outline" size="lg" onClick={() => { setActiveCategory("All"); setSearchText(""); }}>{en ? "Explore all pieces" : "استكشف كل المنتجات"} <ArrowUpRight size={16} /></Button></div>
        </section>

        <section id="stores" className={styles.sellerBanner}>
          <div className={styles.sellerImage}><img src="https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=1100&q=85" alt="Fashion boutique" loading="lazy" /></div>
          <div className={styles.sellerCopy}><div className={styles.eyebrow}>{en ? "A MARKETPLACE THAT GROWS TOGETHER" : "سوق ينمو بتنوّعنا"}</div><h2>{en ? <>Your store deserves<br /><em>a wider world.</em></> : <>لمتجرك مكان<br /><em>بين اختياراتنا.</em></>}</h2><p>{en ? "Bring your collection to a community that loves discovering independent stores. Set up your shop and start sharing what you make." : "انضم إلى مجتمع يحب اكتشاف المتاجر المستقلة. اعرض تشكيلتك، وعرّف الناس على ما تقدمه، وابدأ رحلتك معنا."}</p><Button size="lg" onClick={() => { window.location.href = "/seller"; }}>{en ? "Open your store" : "أنشئ متجرك الآن"}<ArrowUpRight size={17} /></Button><small>{en ? "Seller applications are reviewed before stores go live." : "تخضع طلبات انضمام البائعين للمراجعة قبل تفعيل المتجر."}</small></div>
        </section>

        <section id="story" className={styles.storySection}><div className={styles.storyQuote}>“</div><p>{en ? "Good style isn't about having more. It's about finding the pieces that mean something to you." : "الأناقة ليست في كثرة ما نملك، بل في العثور على القطع التي تشبهنا وتحمل شيئًا من حكايتنا."}</p><span>{en ? "THE SOUQ STYLE NOTE" : "من حكاية سوق ستايل"}</span></section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerTop}><div className={styles.footerBrand}><div className={styles.brand}><span className={styles.brandMark}>S<span>.</span></span><span className={styles.brandText}>SOUQ <b>STYLE</b><small>{en ? "THE FASHION MARKETPLACE" : "سوق الأزياء المختار"}</small></span></div><p>{en ? "A place for personal style and independent stores." : "مساحة تجمع الذوق الشخصي والمتاجر المستقلة."}</p></div><div className={styles.footerLinks}><a href="#categories">{en ? "Categories" : "التصنيفات"}</a><a href="/stores">{en ? "Stores" : "المتاجر"}</a><a href="/offers">{en ? "Offers" : "العروض"}</a><a href="/workspace">{en ? "My workspace" : "مساحة حسابي"}</a><a href="#stores">{en ? "Sell with us" : "بع معنا"}</a><a href="#story">{en ? "About us" : "من نحن"}</a><a href="#top">{en ? "Back to top" : "العودة للأعلى"}</a></div></div>
        <div className={styles.footerBottom}><span>© 2026 SOUQ STYLE</span><span>{en ? "Made for the way you wear it." : "صُمّم لأسلوبك كما تحبّه."}</span></div>
      </footer>

      {activeProduct && activeProduct.id !== -1 && <div className={styles.modalBackdrop} onMouseDown={() => setActiveProduct(null)}><div className={styles.productModal} onMouseDown={(event) => event.stopPropagation()}><button className={styles.modalClose} onClick={() => setActiveProduct(null)} aria-label="Close"><X size={20} /></button><img src={activeProduct.image} alt="" /><div className={styles.modalDetails}><div className={styles.eyebrow}>{en ? activeProduct.category : activeProduct.categoryAr}</div><h3>{en ? activeProduct.titleEn : activeProduct.titleAr}</h3><div className={styles.modalStore}>{en ? "Sold by " + activeProduct.storeEn : "من متجر " + activeProduct.storeAr}</div><div className={styles.modalPrice}>{money(activeProduct.price, en)}</div><label>{en ? "Choose a size" : "اختر المقاس"}</label><div className={styles.sizeChoices}>{activeProduct.sizes.map((size) => <button key={size} className={selectedSize === size ? styles.sizeSelected : ""} onClick={() => setSelectedSize(size)}>{size}</button>)}</div><label>{en ? "Available colors" : "الألوان المتاحة"}</label><div className={styles.colorChoices}>{(activeProduct.variants?.length ? [...new Set(activeProduct.variants.map((variant) => variant.colorLabel || variant.colorHex || "").filter(Boolean))] : activeProduct.colors).map((color) => <button type="button" key={color} className={selectedColor === color ? styles.colorSelected : ""} title={color} onClick={() => setSelectedColor(color)} style={{ backgroundColor: color.startsWith("#") ? color : (activeProduct.variants?.find((variant) => (variant.colorLabel || variant.colorHex) === color)?.colorHex || "#d9c6b4") }} />)}</div><Button size="lg" className={styles.fullButton} disabled={Boolean(activeProduct.variants?.length && !activeProduct.variants.some((variant) => (variant.sizeLabel || "") === selectedSize && (variant.colorLabel || variant.colorHex || "") === selectedColor && variant.stockQuantity > 0))} onClick={() => addToCart(activeProduct)}>{en ? "Add to bag" : "أضف إلى السلة"}<ShoppingBag size={17} /></Button><p className={styles.modalHint}>{typeof activeProduct.id === "number" ? (en ? "Preview item only — sample products cannot be purchased." : "منتج تجريبي للمعاينة فقط، ولا يمكن إتمام شرائه.") : (en ? "Stock is checked again by the server when you place your order." : "سيتم إعادة التحقق من المخزون من الخادم عند تأكيد الطلب.")}</p></div></div></div>}
      {activeProduct?.id === -1 && <div className={styles.modalBackdrop} onMouseDown={() => setActiveProduct(null)}><div className={styles.cartModal} onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={en ? "Shopping bag" : "سلة التسوق"}>
        <button className={styles.modalClose} onClick={() => setActiveProduct(null)} aria-label={en ? "Close bag" : "إغلاق السلة"}><X size={20} /></button>
        <ShoppingBag size={29} /><h3>{en ? "Your shopping bag" : "سلة التسوق"}</h3>
        <p>{cartCount ? (en ? `${cartCount} item(s) in your bag.` : `لديك ${cartCount} قطعة في السلة.`) : (en ? "Your bag is waiting for something lovely." : "سلتك بانتظار قطعك المفضلة.")}</p>
        {cart.length > 0 && <div className={styles.cartLines}>{cart.map((line, index) => <div className={styles.cartLine} key={String(line.productId) + ":" + index}>
          <div className={styles.cartLineDetails}>
            <span>{en ? line.titleEn : line.titleAr}</span>
            <small>{line.size || (en ? "One size" : "مقاس موحد")} · {line.color || (en ? "Default color" : "اللون الافتراضي")}</small>
            <div className={styles.quantityControl}>
              <button type="button" onClick={() => changeCartQuantity(index, -1)} aria-label={en ? "Decrease quantity" : "تقليل الكمية"}>−</button>
              <b>{line.quantity}</b>
              <button type="button" onClick={() => changeCartQuantity(index, 1)} aria-label={en ? "Increase quantity" : "زيادة الكمية"} disabled={line.quantity >= 20}>+</button>
              <button type="button" className={styles.removeLine} onClick={() => removeCartLine(index)}>{en ? "Remove" : "حذف"}</button>
            </div>
          </div>
          <b>{money(line.price * line.quantity, en)}</b>
        </div>)}</div>}
        {cart.length > 0 && <div className={styles.cartTotal}><span>{en ? "Estimated products total" : "إجمالي المنتجات التقديري"}</span><b>{money(cartTotal, en)}</b></div>}
        {liveCartCount > 0 && <a className={styles.checkoutLink} href="/checkout">{en ? "Continue to checkout" : "متابعة إلى إتمام الطلب"}<ArrowUpRight size={16}/></a>}
        {cart.length > liveCartCount && <small>{en ? "Preview items cannot be purchased and are excluded from checkout." : "المنتجات التجريبية لا يمكن شراؤها، وسيتم استبعادها من إتمام الطلب."}<button type="button" className={styles.clearPreview} onClick={() => setCart((current) => current.filter((line) => typeof line.productId === "string" && Boolean(line.variantId)))}>{en ? "Remove preview items" : "حذف المنتجات التجريبية"}</button></small>}
        <Button variant="outline" className={styles.fullButton} onClick={() => setActiveProduct(null)}>{en ? "Continue exploring" : "متابعة التسوق"}</Button>
      </div></div>}
      {favoritesOpen && <div className={styles.modalBackdrop} onMouseDown={() => setFavoritesOpen(false)}><div className={styles.cartModal} onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={en ? "Saved items" : "قائمة المفضلة"}>
        <button className={styles.modalClose} onClick={() => setFavoritesOpen(false)} aria-label={en ? "Close saved items" : "إغلاق المفضلة"}><X size={20} /></button>
        <Heart size={29} /><h3>{en ? "Your saved pieces" : "قطعك المحفوظة"}</h3>
        {favorites.length === 0 ? <p>{en ? "Save pieces you love and return to them anytime." : "احفظ القطع التي تعجبك لتعود إليها في أي وقت."}</p> : <div className={styles.savedList}>
          {displayProducts.filter((product) => favorites.includes(product.id)).map((product) => <div className={styles.savedItem} key={product.id}>
            <button type="button" className={styles.savedProduct} onClick={() => { setFavoritesOpen(false); openProduct(product); }}>
              <img src={product.image} alt="" /><span><b>{en ? product.titleEn : product.titleAr}</b><small>{en ? product.storeEn : product.storeAr}</small><strong>{money(product.price, en)}</strong></span>
            </button>
            <button type="button" className={styles.savedRemove} onClick={() => toggleFavorite(product.id)} aria-label={en ? "Remove from saved items" : "إزالة من المفضلة"}>×</button>
          </div>)}
        </div>}
        <Button variant="outline" className={styles.fullButton} onClick={() => setFavoritesOpen(false)}>{en ? "Continue exploring" : "متابعة التسوق"}</Button>
      </div></div>}
      {sellerModal && <div className={styles.modalBackdrop} onMouseDown={() => setSellerModal(false)}><div className={styles.cartModal} onMouseDown={(event) => event.stopPropagation()}><button className={styles.modalClose} onClick={() => setSellerModal(false)}><X size={20} /></button><div className={styles.sellerModalIcon}><Store size={27} /></div><div className={styles.eyebrow}>{en ? "SELL ON SOUQ STYLE" : "انضم إلى سوق ستايل"}</div><h3>{en ? "Make room for your story." : "افتح لمتجرك مساحة جديدة."}</h3><p>{en ? "Seller registration and store review will be available after the live account system is connected." : "سيصبح تسجيل البائعين وتقديم طلب اعتماد المتجر متاحًا بعد تفعيل نظام الحسابات وقاعدة البيانات الحية."}</p><Button className={styles.fullButton} onClick={() => setSellerModal(false)}>{en ? "Got it" : "حسنًا"}</Button></div></div>}
      <div className={styles.mobileDock}><button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}><Store size={18} /><span>{en ? "Home" : "الرئيسية"}</span></button><button onClick={() => document.getElementById("categories")?.scrollIntoView({ behavior: "smooth" })}><Search size={18} /><span>{en ? "Browse" : "تسوّق"}</span></button><button onClick={() => setActiveProduct({ ...sampleProducts[0], id: -1 })}><ShoppingBag size={18} /><span>{en ? "Bag" : "السلة"}{cartCount > 0 && <i>{cartCount}</i>}</span></button><button onClick={() => { window.location.href = "/seller"; }}><UserRound size={18} /><span>{en ? "Sell" : "بيع"}</span></button></div>
    </div>
  );
}

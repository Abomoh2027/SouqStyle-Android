import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Bell, BriefcaseBusiness, Boxes, ChartNoAxesCombined, Globe2, Heart, Package, ShieldCheck, ShoppingBag, Store, Tag, Users } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./workspace.module.css";

type Summary = { buyerOrders: number; storeOrders: number; unreadNotifications: number; favorites: number; products: number; offers: number };
type WorkspaceCard = { title: string; titleEn: string; description: string; descriptionEn: string; href: string; icon: typeof Package; show: boolean; count?: number; countLabel?: string; countLabelEn?: string };

const roleNames: Record<string, [string, string]> = {
  system_developer: ["مطوّر النظام", "System developer"], system_admin: ["مدير النظام", "System administrator"],
  seller: ["التاجر / صاحب المتجر", "Seller / store owner"], sales_manager: ["مدير المبيعات", "Sales manager"],
  sales_staff: ["موظف المبيعات", "Sales staff"], marketing_manager: ["مدير التسويق", "Marketing manager"],
  marketing_staff: ["موظف التسويق", "Marketing staff"], customer: ["العميل", "Customer"],
};

export default function WorkspacePage() {
  const { authState, logout } = useAuth();
  const { language, setLanguage, en } = useAppLanguage();
  const [summary, setSummary] = useState<Summary>({ buyerOrders: 0, storeOrders: 0, unreadNotifications: 0, favorites: 0, products: 0, offers: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const user = authState.type === "authenticated" ? authState.user : null;
  const accessRole = user?.accessRole || (user?.role === "admin" ? "system_admin" : user?.role === "seller" ? "seller" : "customer");
  const stores = user?.storeAccess || [];
  const isSystemAdmin = accessRole === "system_developer" || accessRole === "system_admin" || user?.role === "admin";
  const canSeeOffers = stores.some((store) => store.permissions.includes("*") || store.permissions.some((permission) => permission.startsWith("offers.")));
  const canSeeOrders = stores.some((store) => store.permissions.includes("*") || store.permissions.includes("orders.view"));
  const canSeeReports = stores.some((store) => store.permissions.includes("*") || store.permissions.includes("reports.view"));
  const canSeeInventory = isSystemAdmin || stores.some((store) => store.isOwner || store.permissions.includes("*") || store.permissions.includes("products.edit"));
  const canManageTeam = isSystemAdmin || stores.some((store) => store.isOwner || store.permissions.includes("*") || store.permissions.includes("team.manage"));
  const roleName = roleNames[accessRole] || ["مستخدم", "User"];

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    let active = true;
    fetch("/_api/workspace/summary", { credentials: "include" }).then(async (response) => {
      const payload = superjson.parse<Summary & { error?: string }>(await response.text());
      if (!response.ok) throw new Error(payload.error || (en ? "Could not load the workspace summary." : "تعذر تحميل ملخص مساحة العمل"));
      if (active) setSummary(payload);
    }).catch((e) => { if (active) setError(e instanceof Error ? e.message : (en ? "Could not load the summary." : "تعذر تحميل الملخص")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id]);

  const cards: WorkspaceCard[] = [
    { title: "طلباتي", titleEn: "My orders", description: "حالة الشراء والفواتير وتتبع الطلبات", descriptionEn: "Purchase status, receipts and order tracking", href: "/orders", icon: Package, show: true, count: summary.buyerOrders, countLabel: "طلب", countLabelEn: "orders" },
    { title: "المفضلة", titleEn: "Saved items", description: "المنتجات التي حفظتها للرجوع إليها", descriptionEn: "Products you saved for later", href: "/favorites", icon: Heart, show: true, count: summary.favorites, countLabel: "منتج", countLabelEn: "items" },
    { title: "الإشعارات", titleEn: "Notifications", description: "تحديثات الحساب والطلبات والمتجر", descriptionEn: "Account, order and store updates", href: "/notifications", icon: Bell, show: true, count: summary.unreadNotifications, countLabel: "غير مقروء", countLabelEn: "unread" },
    { title: "العروض العامة", titleEn: "Marketplace offers", description: "استكشف التخفيضات والعروض المتاحة", descriptionEn: "Discover current discounts and offers", href: "/offers", icon: Tag, show: true },
    { title: "عروض متجري", titleEn: "My store offers", description: "إضافة العروض وتعديلها وإيقافها", descriptionEn: "Create, edit and pause store offers", href: "/seller/offers", icon: ShoppingBag, show: canSeeOffers, count: summary.offers, countLabel: "عرض", countLabelEn: "offers" },
    { title: "طلبات المتجر", titleEn: "Store orders", description: "متابعة الطلبات وتحديث حالاتها", descriptionEn: "Review orders and update their status", href: "/seller-orders", icon: BriefcaseBusiness, show: canSeeOrders, count: summary.storeOrders, countLabel: "طلب", countLabelEn: "orders" },
    { title: "تقارير المتجر", titleEn: "Store reports", description: "المبيعات والطلبات والمنتجات والعروض", descriptionEn: "Sales, orders, products and offers", href: "/workspace/reports", icon: ChartNoAxesCombined, show: canSeeReports },
    { title: "مخزون المتجر", titleEn: "Store inventory", description: "جرد المقاسات والألوان وتسوية الكميات وسجل الحركات", descriptionEn: "Sizes, colors, stock adjustments and movement history", href: "/seller/inventory", icon: Boxes, show: canSeeInventory },
    { title: "إدارة فريق المتجر", titleEn: "Store team", description: "إضافة الموظفين وتفويض صلاحيات محددة وفق نطاقك", descriptionEn: "Invite staff and delegate permitted tasks", href: "/seller/team", icon: Users, show: canManageTeam },
    { title: "إدارة المتجر", titleEn: "Manage store", description: "بيانات المتجر والمنتجات والمخزون", descriptionEn: "Store details, products and inventory", href: "/seller", icon: Store, show: stores.some((store) => store.isOwner || store.permissions.includes("*") || store.permissions.includes("products.create")) || user?.role === "seller" },
    { title: "لوحة النظام", titleEn: "Admin dashboard", description: "طلبات المتاجر والمنتجات والمدفوعات", descriptionEn: "Store applications, products and payments", href: "/admin", icon: ShieldCheck, show: isSystemAdmin },
    { title: "إدارة المتاجر والمنتجات", titleEn: "Stores and products", description: "اعتماد وإيقاف المتاجر والمنتجات وضبط نسب العمولة", descriptionEn: "Approve stores and products and manage commission settings", href: "/admin/management", icon: Store, show: isSystemAdmin },
    { title: "إدارة المستخدمين", titleEn: "User management", description: "متابعة الحسابات وتعليقها وإعادة تفعيلها وإبطال الجلسات", descriptionEn: "Review, suspend, reactivate accounts and revoke sessions", href: "/admin/accounts", icon: Users, show: isSystemAdmin },
    { title: "تقارير المنصة", titleEn: "Platform reports", description: "مبيعات موثقة حسب العملة وأداء المتاجر والمخزون", descriptionEn: "Currency-aware sales, store performance and inventory", href: "/admin/reports", icon: ChartNoAxesCombined, show: isSystemAdmin },
    { title: "صلاحيات العملاء", titleEn: "Customer access", description: "منح دور العميل للحسابات المسجلة", descriptionEn: "Grant shopping access to registered accounts", href: "/admin/customers", icon: Users, show: isSystemAdmin },
    { title: "إدارة الأدوار العليا", titleEn: "Privileged roles", description: "منح مديري النظام ومراجعة الصلاحيات", descriptionEn: "Manage system administrators and privileged roles", href: "/admin/access", icon: ShieldCheck, show: accessRole === "system_developer" },
  ].filter((card) => card.show);

  if (authState.type === "loading") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.loading}>{en ? "Checking your account…" : "جارٍ التحقق من الحساب…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.loading}><div className={styles.header}><Link to="/" className={styles.brand}>S. SOUQ STYLE</Link><button className={styles.logout} onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button></div><h1>{en ? "Your workspace" : "مساحة العمل"}</h1><p>{en ? "Sign in to access your account dashboard." : "سجّل الدخول للوصول إلى لوحة حسابك."}</p><Link to="/login">{en ? "Sign in" : "تسجيل الدخول"}</Link></div></main>;
  if (!user) return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.loading}>{en ? "Could not read account details." : "تعذر قراءة بيانات الحساب."}</div></main>;

  const storeStatus = (status: string) => status === "active" ? (en ? "Approved" : "معتمد") : status === "pending" ? (en ? "Pending approval" : "بانتظار الاعتماد") : status;

  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <header className={styles.header}>
        <Link to="/" className={styles.brand}><span>S.</span> SOUQ STYLE <small>{en ? "WORKSPACE" : "مساحة العمل"}</small></Link>
        <div>
          <Link to="/" className={styles.storeLink}>{en ? <><ArrowLeft size={15}/> Store</> : <><ArrowRight size={15}/> المتجر</>}</Link>
          <button onClick={() => setLanguage(en ? "ar" : "en")} className={styles.logout}><Globe2 size={14}/>{en ? "العربية" : "English"}</button>
          <button onClick={() => void logout()} className={styles.logout}>{en ? "Sign out" : "تسجيل الخروج"}</button>
        </div>
      </header>
      <section className={styles.hero}>
        <div className={styles.eyebrow}>PERSONAL WORKSPACE</div>
        <h1>{en ? <>Welcome back, {user.displayName}</> : <>مرحباً، {user.displayName}</>}</h1>
        <p>{en ? "Your private space to manage activity, purchases, store offers and notifications across Souq Style." : "مساحتك الخاصة لإدارة نشاطك ومتابعة مشترياتك وعروضك وإشعاراتك في سوق ستايل."}</p>
        <div className={styles.profile}><div className={styles.avatar}>{user.displayName.slice(0, 1)}</div><div><strong>{roleName[en ? 1 : 0]}</strong><span>{user.email}</span></div></div>
      </section>
      {error && <div className={styles.error}>{error}</div>}
      {accessRole === "customer" && !user.customerAccessGranted && <div className={styles.customerPending}><strong>{en ? "Shopping access is awaiting activation" : "صلاحيات التسوق بانتظار التفعيل"}</strong><span>{en ? "You can browse products and offers, but checkout and saving products require administrator approval for the customer role." : "يمكنك تصفح المنتجات والعروض، لكن إتمام الشراء وحفظ المنتجات يتطلبان موافقة مدير النظام على دور العميل."}</span></div>}
      <section className={styles.stats}>
        <div><Package/><b>{loading ? "—" : summary.buyerOrders}</b><span>{en ? "My orders" : "طلباتي"}</span></div>
        <div><Heart/><b>{loading ? "—" : summary.favorites}</b><span>{en ? "Saved items" : "المفضلة"}</span></div>
        <div><Bell/><b>{loading ? "—" : summary.unreadNotifications}</b><span>{en ? "Unread notifications" : "إشعارات غير مقروءة"}</span></div>
        {stores.length > 0 && <div><Tag/><b>{loading ? "—" : summary.offers}</b><span>{en ? "Store offers" : "عروض المتجر"}</span></div>}
      </section>
      {stores.length > 0 && <section className={styles.stores}><h2>{en ? "Stores linked to your account" : "المتاجر المرتبطة بحسابك"}</h2><div className={styles.storeGrid}>{stores.map((store) => <article key={store.storeId}><Store/><div><strong>{en ? (store.nameEn || store.nameAr) : store.nameAr}</strong><span>{store.isOwner ? (en ? "Store owner" : "مالك المتجر") : (roleNames[store.roleKey]?.[en ? 1 : 0] || store.roleKey)} · {storeStatus(store.status)}</span></div></article>)}</div></section>}
      <section className={styles.section}>
        <div className={styles.sectionHeading}><div><span>{en ? "YOUR SERVICES" : "خدماتك"}</span><h2>{en ? "Workspace shortcuts" : "مسارات مساحة العمل"}</h2></div><Link to="/" className={styles.viewStore}>{en ? "Browse marketplace" : "تصفح السوق"} <ArrowLeft size={14}/></Link></div>
        <div className={styles.grid}>{cards.map((card) => <Link className={styles.card} to={card.href} key={card.href}><div className={styles.cardTop}><span><card.icon size={21}/></span>{card.count !== undefined && <small>{card.count} {en ? card.countLabelEn : card.countLabel}</small>}</div><h3>{en ? card.titleEn : card.title}</h3><p>{en ? card.descriptionEn : card.description}</p><div className={styles.cardLink}>{en ? "Open page" : "فتح الصفحة"} <ArrowLeft size={14}/></div></Link>)}</div>
      </section>
      <footer className={styles.footer}>SOUQ STYLE · {en ? "A private, secure space for every account" : "مساحة مستقلة وآمنة لكل حساب"}</footer>
    </main>
  );
}

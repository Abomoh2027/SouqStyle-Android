import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, Bell, Boxes, ChartNoAxesCombined, ChevronLeft,
  CreditCard, Globe2, Heart, Home, LayoutDashboard, LogOut, Package,
  ShieldCheck, ShoppingBag, Store, Tag, Users, UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import superjson from "superjson";
import { useAuth } from "../helpers/useAuth";
import { useAppLanguage } from "../helpers/useAppLanguage";
import styles from "./account.module.css";

type Summary = {
  buyerOrders: number;
  storeOrders: number;
  unreadNotifications: number;
  favorites: number;
  products: number;
  offers: number;
};

type AccountAction = {
  href: string;
  icon: LucideIcon;
  ar: string;
  en: string;
  arDescription: string;
  enDescription: string;
  count?: number;
};

const roleNames: Record<string, { ar: string; en: string }> = {
  system_developer: { ar: "مطوّر النظام", en: "System developer" },
  system_admin: { ar: "مدير النظام", en: "System administrator" },
  seller: { ar: "التاجر / صاحب المتجر", en: "Seller / store owner" },
  sales_manager: { ar: "مدير المبيعات", en: "Sales manager" },
  sales_staff: { ar: "موظف المبيعات", en: "Sales staff" },
  marketing_manager: { ar: "مدير التسويق", en: "Marketing manager" },
  marketing_staff: { ar: "موظف التسويق", en: "Marketing staff" },
  customer: { ar: "العميل", en: "Customer" },
};

const permissionNames: Record<string, string> = {
  "orders.view": "عرض الطلبات",
  "orders.update": "تحديث الطلبات",
  "products.create": "إضافة المنتجات",
  "products.edit": "تعديل المنتجات",
  "products.delete": "حذف المنتجات",
  "inventory.manage": "إدارة المخزون",
  "offers.view": "عرض العروض",
  "offers.create": "إنشاء العروض",
  "offers.edit": "تعديل العروض",
  "offers.delete": "حذف العروض",
  "reports.view": "عرض التقارير",
  "team.manage": "إدارة الفريق",
  "customers.view": "عرض العملاء",
};

function AccountRow({ item, en }: { item: AccountAction; en: boolean }) {
  const Icon = item.icon;
  return (
    <Link to={item.href} className={styles.actionRow}>
      <span className={styles.actionIcon}><Icon size={18} strokeWidth={1.8} /></span>
      <span className={styles.actionCopy}>
        <strong>{en ? item.en : item.ar}</strong>
        <small>{en ? item.enDescription : item.arDescription}</small>
      </span>
      {item.count !== undefined && <span className={styles.count}>{item.count}</span>}
      <ChevronLeft className={styles.rowArrow} size={17} />
    </Link>
  );
}

export default function AccountPage() {
  const { authState, logout } = useAuth();
  const navigate = useNavigate();
  const { language, setLanguage, en } = useAppLanguage();
  const [summary, setSummary] = useState<Summary>({
    buyerOrders: 0, storeOrders: 0, unreadNotifications: 0, favorites: 0, products: 0, offers: 0,
  });
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const user = authState.type === "authenticated" ? authState.user : null;
  const stores = user?.storeAccess ?? [];
  const accessRole = user?.accessRole || (user?.role === "admin" ? "system_admin" : user?.role === "seller" ? "seller" : "customer");
  const isSystemAdmin = accessRole === "system_developer" || accessRole === "system_admin" || user?.role === "admin";
  const isDeveloper = accessRole === "system_developer";
  const hasStorePermission = (permission: string) => stores.some((store) =>
    store.isOwner || store.permissions.includes("*") || store.permissions.includes(permission)
  );
  const canSeeOffers = hasStorePermission("offers.view") || hasStorePermission("offers.create") || hasStorePermission("offers.edit");
  const canSeeOrders = hasStorePermission("orders.view");
  const canSeeReports = hasStorePermission("reports.view");
  const canSeeInventory = isSystemAdmin || hasStorePermission("products.edit") || hasStorePermission("inventory.manage");
  const canManageTeam = isSystemAdmin || hasStorePermission("team.manage");
  const canManageStore = stores.some((store) => store.isOwner || store.permissions.includes("*") || store.permissions.includes("products.create")) || user?.role === "seller";

  useEffect(() => {
    if (!user) {
      setSummaryLoading(false);
      return;
    }
    let active = true;
    setSummaryLoading(true);
    fetch("/_api/workspace/summary", { credentials: "include" })
      .then(async (response) => {
        const payload = superjson.parse<Summary & { error?: string }>(await response.text());
        if (!response.ok) throw new Error(payload.error || "تعذر تحميل ملخص الحساب");
        if (active) setSummary(payload);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "تعذر تحميل ملخص الحساب");
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });
    return () => { active = false; };
  }, [user?.id]);

  const changeLanguage = (next: "ar" | "en") => {
    setLanguage(next);
  };

  const signOut = async () => {
    setSigningOut(true);
    setError("");
    try {
      await logout();
      navigate("/", { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : (en ? "Sign out failed. Try again." : "تعذر تسجيل الخروج. حاول مرة أخرى."));
      setSigningOut(false);
    }
  };

  const buyerActions: AccountAction[] = [
    { href: "/orders", icon: Package, ar: "طلباتي", en: "My orders", arDescription: "الفواتير ومتابعة حالة مشترياتك", enDescription: "Receipts and updates for your purchases", count: summary.buyerOrders },
    { href: "/notifications", icon: Bell, ar: "الإشعارات", en: "Notifications", arDescription: "آخر تحديثات الحساب والطلبات", enDescription: "The latest account and order updates", count: summary.unreadNotifications },
    { href: "/favorites", icon: Heart, ar: "المفضلة", en: "Saved items", arDescription: "المنتجات التي احتفظت بها", enDescription: "Products you saved for later", count: summary.favorites },
    { href: "/offers", icon: Tag, ar: "العروض المتاحة", en: "Available offers", arDescription: "اكتشف التخفيضات والفرص الجديدة", enDescription: "Discover current deals and new finds" },
  ];

  const sellerActions: AccountAction[] = [
    ...(canManageStore ? [{ href: "/seller", icon: Store, ar: "إدارة المتجر والمنتجات", en: "Store and products", arDescription: "بيانات المتجر والمنتجات وطلب فتح متجر", enDescription: "Store details, products and store applications" }] : []),
    ...(canSeeOrders ? [{ href: "/seller-orders", icon: ShoppingBag, ar: "طلبات المتجر", en: "Store orders", arDescription: "متابعة الطلبات وتحديث حالاتها", enDescription: "Review orders and update their status", count: summary.storeOrders }] : []),
    ...(canSeeOffers ? [{ href: "/seller/offers", icon: Tag, ar: "عروض المتجر", en: "Store offers", arDescription: "إنشاء العروض وتعديلها وإيقافها", enDescription: "Create, edit and pause store offers", count: summary.offers }] : []),
    ...(canSeeInventory ? [{ href: "/seller/inventory", icon: Boxes, ar: "المخزون", en: "Inventory", arDescription: "الكميات والمقاسات والألوان وحركات المخزون", enDescription: "Stock, sizes, colors and inventory movements" }] : []),
    ...(canManageTeam ? [{ href: "/seller/team", icon: Users, ar: "إدارة فريق المتجر", en: "Store team", arDescription: "إدارة الموظفين والصلاحيات الممنوحة", enDescription: "Manage staff and delegated permissions" }] : []),
    ...(canSeeReports ? [{ href: "/workspace/reports", icon: ChartNoAxesCombined, ar: "تقارير المتجر", en: "Store reports", arDescription: "ملخص المبيعات والطلبات والأداء", enDescription: "Sales, orders and performance summaries" }] : []),
  ];

  const adminActions: AccountAction[] = [
    { href: "/admin", icon: LayoutDashboard, ar: "لوحة الإدارة", en: "Admin dashboard", arDescription: "نظرة عامة على عمليات المنصة", enDescription: "Overview of marketplace operations" },
    { href: "/admin/management", icon: Store, ar: "المتاجر والمنتجات", en: "Stores and products", arDescription: "اعتماد المتاجر والمنتجات وإدارتها", enDescription: "Review and manage stores and products" },
    { href: "/admin/accounts", icon: Users, ar: "حسابات المستخدمين", en: "User accounts", arDescription: "إدارة الحسابات وحالاتها", enDescription: "Manage accounts and their status" },
    { href: "/admin/reports", icon: ChartNoAxesCombined, ar: "تقارير المنصة", en: "Platform reports", arDescription: "المبيعات وأداء المتاجر", enDescription: "Sales and store performance" },
    { href: "/admin/finance", icon: CreditCard, ar: "الإدارة المالية", en: "Finance", arDescription: "المدفوعات والرسوم والتسويات", enDescription: "Payments, fees and settlements" },
    { href: "/admin/customers", icon: UserRound, ar: "صلاحيات العملاء", en: "Customer access", arDescription: "مراجعة تفعيل صلاحيات التسوق", enDescription: "Review customer shopping access" },
    ...(isDeveloper ? [{ href: "/admin/access", icon: ShieldCheck, ar: "الأدوار العليا", en: "Privileged roles", arDescription: "إدارة مديري النظام وصلاحياتهم", enDescription: "Manage system administrators and roles" }] : []),
  ];

  const groups = [
    { key: "buyer", title: en ? "Shopping account" : "حساب المشتري", note: en ? "Orders, saved products and updates" : "طلباتك ومنتجاتك المحفوظة وآخر التحديثات", items: buyerActions },
    ...(sellerActions.length ? [{ key: "seller", title: en ? "Seller center" : "مركز التاجر والفريق", note: en ? "Tools available for your store role" : "الأدوات التي تسمح بها صلاحيات متجرك", items: sellerActions }] : []),
    ...(isSystemAdmin ? [{ key: "admin", title: en ? "Administration" : "إدارة المنصة", note: en ? "Restricted tools for authorized administrators" : "أدوات مخصصة للحسابات الإدارية المخوّلة", items: adminActions }] : []),
  ];

  const roleName = roleNames[accessRole] || roleNames.customer;
  const permissionLabel = (permission: string) => permissionNames[permission] || permission;
  const storeStatus = (status: string) => status === "active" ? (en ? "Active" : "معتمد") : status === "pending" ? (en ? "Pending approval" : "بانتظار الاعتماد") : status === "suspended" ? (en ? "Suspended" : "موقوف") : status;

  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <header className={styles.topbar}>
        <Link to="/" className={styles.brand} aria-label="Souq Style home">
          <span className={styles.brandMark}>S.</span>
          <span className={styles.brandName}>SOUQ <b>STYLE</b><small>{en ? "THE FASHION MARKETPLACE" : "سوق الأزياء المختار"}</small></span>
        </Link>
        <div className={styles.topActions}>
          <Link to="/" className={styles.storeLink}><ArrowRight size={15} className={en ? styles.flip : ""} />{en ? "Store" : "المتجر"}</Link>
          <button type="button" className={styles.languageButton} onClick={() => changeLanguage(en ? "ar" : "en")} aria-label={en ? "Switch to Arabic" : "Switch to English"}>
            <Globe2 size={15} />{en ? "العربية" : "EN"}
          </button>
        </div>
      </header>

      <div className={styles.content}>
        <section className={styles.intro}>
          <span className={styles.eyebrow}>{en ? "YOUR SOUQ STYLE SPACE" : "مساحتك في سوق ستايل"}</span>
          <h1>{user ? (en ? <>Welcome back,<br /><em>{user.displayName}</em></> : <>مرحباً بعودتك،<br /><em>{user.displayName}</em></>) : (en ? "Your account" : "حسابك الشخصي")}</h1>
          <p>{en ? "A clear place for your purchases, store access and account tools." : "مساحة واحدة تجمع مشترياتك وعضويات متاجرك وأدوات حسابك."}</p>
        </section>

        {authState.type === "loading" ? (
          <section className={styles.loadingCard}><span className={styles.loader} />{en ? "Checking your account…" : "جارٍ التحقق من حسابك…"}</section>
        ) : user ? (
          <>
            <section className={styles.profileCard}>
              {user.avatarUrl ? <img className={styles.avatar} src={user.avatarUrl} alt="" /> : <span className={styles.avatarFallback}><UserRound size={25} /></span>}
              <div className={styles.profileCopy}>
                <strong>{user.displayName}</strong>
                <span className={styles.email} dir="ltr">{user.email}</span>
                <span className={styles.roleBadge}>{en ? roleName.en : roleName.ar}</span>
              </div>
              <button className={styles.signOut} type="button" onClick={() => void signOut()} disabled={signingOut}>
                <LogOut size={16} />{signingOut ? (en ? "Signing out…" : "جارٍ الخروج…") : (en ? "Sign out" : "خروج")}
              </button>
            </section>

            <section className={styles.stats} aria-label={en ? "Account summary" : "ملخص الحساب"}>
              <div><Package size={18} /><strong>{summaryLoading ? "—" : summary.buyerOrders}</strong><small>{en ? "My orders" : "طلباتي"}</small></div>
              <div><Heart size={18} /><strong>{summaryLoading ? "—" : summary.favorites}</strong><small>{en ? "Saved" : "المفضلة"}</small></div>
              <div><Bell size={18} /><strong>{summaryLoading ? "—" : summary.unreadNotifications}</strong><small>{en ? "Unread" : "غير مقروء"}</small></div>
              <div><Tag size={18} /><strong>{summaryLoading ? "—" : summary.offers}</strong><small>{en ? "Offers" : "العروض"}</small></div>
            </section>

            {error && <div className={styles.error}>{error}</div>}
            {accessRole === "customer" && !user.customerAccessGranted && (
              <div className={styles.pendingNotice}>
                <strong>{en ? "Shopping access is awaiting activation" : "صلاحيات التسوق بانتظار التفعيل"}</strong>
                <span>{en ? "You can browse the marketplace. Completing purchases and saving products requires customer access approval." : "يمكنك تصفح السوق، أما إتمام الشراء وحفظ المنتجات فيتطلبان تفعيل صلاحيات العميل من الإدارة."}</span>
              </div>
            )}

            {stores.length > 0 && (
              <section className={styles.group}>
                <div className={styles.groupHeading}><div><span>{en ? "YOUR STORE ACCESS" : "عضوياتك"}</span><h2>{en ? "Stores linked to your account" : "المتاجر المرتبطة بحسابك"}</h2></div><span className={styles.groupCount}>{stores.length}</span></div>
                <div className={styles.storeList}>
                  {stores.map((store) => (
                    <article className={styles.storeCard} key={store.storeId}>
                      <div className={styles.storeCardTop}>
                        <span className={styles.storeIcon}><Store size={18} /></span>
                        <div className={styles.storeInfo}>
                          <strong>{en ? (store.nameEn || store.nameAr) : store.nameAr}</strong>
                          <small>{store.isOwner ? (en ? "Store owner" : "مالك المتجر") : (roleNames[store.roleKey]?.[en ? "en" : "ar"] || store.roleKey)} · {storeStatus(store.status)}</small>
                        </div>
                      </div>
                      <div className={styles.permissions}>
                        {store.permissions.includes("*") ? <span>{en ? "All store permissions" : "جميع صلاحيات المتجر"}</span> : store.permissions.slice(0, 5).map((permission) => <span key={permission}>{permissionLabel(permission)}</span>)}
                        {!store.permissions.includes("*") && store.permissions.length > 5 && <span>+{store.permissions.length - 5}</span>}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {groups.map((group) => (
              <section className={styles.group} key={group.key}>
                <div className={styles.groupHeading}><div><span>{group.key === "buyer" ? "PERSONAL" : group.key === "seller" ? "STORE OPERATIONS" : "SYSTEM ACCESS"}</span><h2>{group.title}</h2><p>{group.note}</p></div></div>
                <div className={styles.actionList}>
                  {group.items.map((item) => <AccountRow key={item.href} item={item} en={en} />)}
                </div>
              </section>
            ))}

            <Link to="/workspace" className={styles.workspaceLink}>
              <span className={styles.workspaceIcon}><LayoutDashboard size={20} /></span>
              <span><strong>{en ? "Open full workspace" : "فتح مساحة العمل الكاملة"}</strong><small>{en ? "View all available tools and reports" : "عرض جميع الأدوات والتقارير المتاحة لحسابك"}</small></span>
              <ChevronLeft className={styles.rowArrow} size={18} />
            </Link>
          </>
        ) : (
          <section className={styles.guestCard}>
            <span className={styles.guestIcon}><UserRound size={27} /></span>
            <h2>{en ? "Your style journey starts here" : "ابدأ رحلتك في سوق ستايل"}</h2>
            <p>{en ? "Sign in or create an account to follow orders, save products and manage your store access." : "سجّل الدخول أو أنشئ حساباً لمتابعة طلباتك وحفظ المنتجات والوصول إلى مساحة متجرك."}</p>
            <Link to="/login" className={styles.primaryButton}>{en ? "Sign in or create account" : "تسجيل الدخول أو إنشاء حساب"}<ArrowLeft size={16} className={en ? styles.flip : ""} /></Link>
          </section>
        )}

        <section className={styles.languageSection}>
          <div><span>{en ? "PREFERENCES" : "التفضيلات"}</span><h2>{en ? "Display language" : "لغة العرض"}</h2></div>
          <div className={styles.languageChoices}>
            <button type="button" onClick={() => changeLanguage("ar")} className={language === "ar" ? styles.languageActive : ""} aria-pressed={language === "ar"}>العربية</button>
            <button type="button" onClick={() => changeLanguage("en")} className={language === "en" ? styles.languageActive : ""} aria-pressed={language === "en"}>English</button>
          </div>
        </section>
        <footer className={styles.footer}>SOUQ STYLE <span>·</span> {en ? "Your marketplace, your space" : "سوقك، ومساحتك الخاصة"}</footer>
      </div>

      <nav className={styles.bottomNav} aria-label={en ? "Main navigation" : "التنقل الرئيسي"}>
        {[{ to: "/", icon: Home, ar: "الرئيسية", en: "Home" }, { to: "/stores", icon: Store, ar: "المتاجر", en: "Stores" }, { to: "/favorites", icon: Heart, ar: "المفضلة", en: "Saved" }, { to: "/checkout", icon: ShoppingBag, ar: "السلة", en: "Bag" }, { to: "/account", icon: UserRound, ar: "حسابي", en: "Account" }].map((item) => {
          const Icon = item.icon;
          const active = item.to === "/account";
          return <Link key={item.to} to={item.to} className={active ? styles.navActive : styles.navItem} aria-current={active ? "page" : undefined}><Icon size={20} /><span>{en ? item.en : item.ar}</span></Link>;
        })}
      </nav>
    </main>
  );
}
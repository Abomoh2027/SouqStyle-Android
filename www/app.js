/* Souq Style standalone Android UI — talks directly to the existing Supabase Edge Function. */
(() => {
  "use strict";

  const API_BASE = "https://kmsvnkjethemjvwtafgp.supabase.co/functions/v1/souqstyle-api";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_xN4_HPg5htM_4eRZ_LEf3w_wE1nACNy";
  const TOKEN_KEY = "souq-style-app-session";
  const REFRESH_TOKEN_KEY = "souq-style-refresh-token";
  const LANG_KEY = "souq-style-language";
  const GUEST_CART_KEY = "souq-style-guest-cart";

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || "",
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY) || "",
    pendingVerificationEmail: "",
    user: null,
    language: localStorage.getItem(LANG_KEY) || "ar",
    route: "home",
    products: [],
    stores: [],
    favoriteIds: [],
    addresses: [],
    cart: [],
    guestCart: loadJson(GUEST_CART_KEY, []),
    orders: [],
    sellerOrders: [],
    inventoryDiscrepancies: [],
    inventoryReportError: "",
    notifications: [],
    unread: 0,
    admin: null,
    adminReviews: null,
    storeTeam: [],
    storeDelegationEnabled: false,
    teamPermissions: [],
    checkoutOptions: null,
    paymentProofQueue: [],
    shipments: [],
    returns: [],
    returnReasons: [],
    category: "all",
    subcategory: "",
    sortBy: "newest",
    search: "",
    storeSlug: "",
    product: null,
    productReviews: [],
    selectedSize: "",
    selectedColor: "",
    selectedVariantId: "",
    busy: false,
  };

  const main = document.getElementById("main-content");
  const modalRoot = document.getElementById("modal-root");
  const toastRoot = document.getElementById("toast");
  let toastTimer = null;

  const EN_TEXT = {
    "الرئيسية":"Home", "المتاجر":"Stores", "العروض":"Offers", "طلباتي":"My orders",
    "الإشعارات":"Notifications", "مساحة المتجر":"Store workspace", "الإدارة":"Admin",
    "المفضلة":"Wishlist", "السلة":"Cart", "دخول / حساب":"Sign in / account",
    "بحث":"Search", "تصفّح المتاجر":"Browse stores", "متاجر مميزة":"Featured stores",
    "كل المتاجر ←":"All stores ←", "العروض والخصومات":"Offers & discounts",
    "المنتجات المفضلة":"Saved products", "سلة التسوق":"Shopping bag", "حسابي":"My account",
    "طلب فتح متجر":"Request a store", "تسجيل الخروج":"Sign out", "تسجيل الدخول":"Sign in",
    "إنشاء حساب":"Create account", "إنشاء حساب جديد":"Create an account", "البريد الإلكتروني":"Email",
    "كلمة المرور":"Password", "رقم الهاتف":"Phone number", "الاسم الكامل":"Full name",
    "إتمام الطلب":"Checkout", "إتمام الطلبات":"Place orders", "تأكيد وإرسال الطلب":"Confirm order",
    "منتجات من المتاجر":"Products from stores", "تسوّق حسب الفئة":"Shop by category",
    "كل المنتجات":"All products", "كل التصنيفات":"All subcategories",
    "ترتيب حسب":"Sort by", "ترتيب المنتجات":"Sort products", "الأحدث":"Newest",
    "الأقل سعراً":"Price: low to high", "الأعلى سعراً":"Price: high to low",
    "الأعلى تقييماً":"Top rated", "الأكثر مبيعاً":"Best selling", "الملابس":"Clothing", "الأحذية":"Shoes", "الحقائب":"Bags",
    "الجمال والعطور":"Beauty & perfumes", "الإكسسوارات":"Accessories", "ملابس":"Clothing",
    "المفروشات والأثاث":"Home furnishings", "مفروشات وأثاث":"Home furnishings", "الأدوات المنزلية":"Home essentials", "أدوات منزلية":"Home essentials", "الحقائب والشنط":"Bags & luggage",
    "فساتين وملابس نسائية":"Women's dresses and clothing", "عبايات وملابس تقليدية":"Abayas and traditional clothing", "بلوزات وقمصان نسائية":"Women's tops and shirts", "أطقم وملابس منزلية":"Sets and loungewear",
    "قمصان وملابس رجالية":"Men's shirts", "بناطيل رجالية":"Men's trousers", "جاكيتات ومعاطف":"Jackets and coats", "ملابس أطفال ومواليد":"Children's clothing",
    "أحذية نسائية":"Women's shoes", "أحذية رجالية":"Men's shoes", "أحذية أولاد":"Boys' shoes", "أحذية بنات":"Girls' shoes", "نعال وشباشب":"Slippers",
    "حقائب وشنط يد":"Handbags", "حقائب كتف":"Shoulder bags", "حقائب ظهر ومدرسية":"Backpacks", "حقائب خصر":"Belt bags", "محافظ وحقائب صغيرة":"Wallets", "حقائب سفر":"Travel bags",
    "مفروشات منزلية":"Home furnishings", "أطقم مفارش وأسرّة":"Bedding sets", "ملايات وأغطية":"Bed linen", "ستائر":"Curtains", "سجاد وموكيت":"Rugs and carpets", "أثاث منزلي":"Furniture", "كنب ومجالس":"Sofas and majlis", "مراتب ومخدات":"Mattresses and pillows",
    "أدوات ومستلزمات المطبخ":"Kitchen essentials", "أدوات الطبخ والتحضير":"Cooking and prep tools", "أواني وأدوات مطبخ":"Cookware and kitchenware", "أدوات تقديم وسفرة":"Tableware", "ديكورات منزلية":"Home decor", "مستلزمات منزلية عامة":"Household essentials", "أدوات تنظيف":"Cleaning tools", "تخزين وتنظيم المنزل":"Home storage and organization",
    "مستلزمات الجمال والعناية":"Beauty and personal care", "مكياج ومستحضرات تجميل":"Makeup", "العناية بالبشرة":"Skincare", "العناية بالشعر":"Haircare", "إكسسوارات عامة":"Accessories", "مجوهرات وحلي":"Jewelry",
    "أحذية":"Shoes", "حقائب":"Bags", "عطور وجمال":"Beauty & perfumes", "إكسسوارات":"Accessories",
    "التصنيف":"Category", "التصنيف الفرعي":"Subcategory", "ساعات":"Watches", "عطور":"Perfumes",
    "إضافة منتج جديد":"Add a product", "طلبات المتجر":"Store orders", "طلباتي":"My orders",
    "طلبات الحسابات والمتاجر":"Account and store requests", "المتاجر":"Stores", "عمولات المنصة":"Platform fees",
    "منح صلاحيات مديري المنصة":"Manage platform administrator permissions", "التجربة":"Trial",
    "إعادة المحاولة":"Retry", "تحديد الكل كمقروء":"Mark all as read", "إضافة إلى السلة":"Add to bag",
    "أضف إلى السلة":"Add to bag", "التفاصيل":"Details", "إزالة":"Remove", "تحديث":"Refresh",
    "اعتماد":"Approve", "رفض":"Reject", "حفظ المنتج":"Save product", "المدينة":"City",
    "العنوان بالتفصيل":"Full address", "المجموع قبل التوصيل":"Subtotal before delivery",
    "إجمالي المنتجات":"Items subtotal", "رسوم التوصيل":"Delivery fee", "التوصيل المجاني":"Free delivery",
    "المجموع":"Total", "English":"English", "لا توجد طلبات بعد":"No orders yet",
    "لا توجد إشعارات جديدة":"No new notifications", "لا توجد متاجر نشطة للعرض الآن":"No active stores to show",
    "لا توجد عروض نشطة حالياً.":"There are no active offers right now.",
    "لم تحفظ أي منتج في المفضلة بعد.":"You have not saved any products yet.",
    "لا توجد منتجات متاحة حالياً.":"No products are available right now.",
    "سجّل الدخول":"Sign in", "مرحباً بك":"Welcome", "متجرك":"Your store",
  };

  function applyTranslations(root) {
    if (state.language !== "en" || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const original = node.nodeValue;
      const trimmed = original.trim();
      if (EN_TEXT[trimmed]) node.nodeValue = original.replace(trimmed, EN_TEXT[trimmed]);
    }
    root.querySelectorAll?.("input[placeholder],textarea[placeholder]").forEach((element) => {
      if (EN_TEXT[element.placeholder]) element.placeholder = EN_TEXT[element.placeholder];
    });
  }

  function loadJson(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key) || "null"); return value ?? fallback; }
    catch { return fallback; }
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function money(value) {
    const number = Number(value || 0);
    const formatted = new Intl.NumberFormat(state.language === "ar" ? "ar-YE" : "en-US", { maximumFractionDigits: 0 }).format(number);
    return state.language === "ar" ? `${formatted} ر.ي` : `${formatted} YER`;
  }

  function dateLabel(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat(state.language === "ar" ? "ar-YE" : "en-GB", { dateStyle: "medium" }).format(date);
  }

  function toast(message, isError = false) {
    toastRoot.textContent = message;
    toastRoot.style.background = isError ? "#8f2d38" : "#252a26";
    toastRoot.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastRoot.classList.remove("show"), 3200);
  }

  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}), apikey: SUPABASE_PUBLISHABLE_KEY };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (options.body !== undefined && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
    const send = async (targetPath, targetOptions, targetHeaders) => fetch(`${API_BASE}${targetPath}`, {
      method: targetOptions.method || "GET",
      headers: targetHeaders,
      body: targetOptions.body === undefined ? undefined : (targetOptions.body instanceof FormData ? targetOptions.body : JSON.stringify(targetOptions.body)),
      cache: "no-store",
      credentials: "omit",
    });
    let response = await send(path, options, headers);
    if (response.status === 401 && state.refreshToken && !options.__retried) {
      try {
        const refreshHeaders = { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" };
        const refreshedResponse = await send("/api/auth", {
          method: "POST",
          body: { action: "refresh", refreshToken: state.refreshToken },
        }, refreshHeaders);
        const refreshed = await refreshedResponse.json().catch(() => ({}));
        if (refreshedResponse.ok && refreshed.token) {
          setAuth(refreshed);
          return api(path, { ...options, __retried: true });
        }
      } catch (refreshError) {
        console.warn("Session refresh failed", refreshError);
      }
      clearAuth();
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || payload.message || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function setAuth(payload) {
    state.pendingVerificationEmail = "";
    state.user = payload?.user || null;
    state.token = payload?.token || state.token;
    state.refreshToken = payload?.refreshToken || state.refreshToken;
    if (state.token) localStorage.setItem(TOKEN_KEY, state.token);
    else localStorage.removeItem(TOKEN_KEY);
    if (state.refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, state.refreshToken);
    else localStorage.removeItem(REFRESH_TOKEN_KEY);
    syncHeader();
  }

  function clearAuth() {
    state.token = "";
    state.refreshToken = "";
    state.user = null;
    state.cart = [];
    state.orders = [];
    state.sellerOrders = [];
    state.favoriteIds = [];
    state.admin = null;
    state.addresses = [];
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    syncHeader();
  }

  function roleLabel(user = state.user) {
    if (!user) return "زائر";
    if (user.isDeveloper || user.role === "developer") return "مطوّر النظام";
    const map = {
      system_admin: "مدير المنصة", admin: "مدير المنصة", merchant: "تاجر",
      sales_manager: "مدير مبيعات", sales_employee: "موظف مبيعات",
      marketing_manager: "مدير تسويق", marketing_employee: "موظف تسويق",
      customer_service_manager: "مدير خدمة العملاء", customer_service_employee: "موظف خدمة العملاء",
      delivery_manager: "مدير التوصيل", delivery_employee: "موظف التوصيل", customer: "عميل",
    };
    return map[user.role] || user.role || "مستخدم";
  }

  function isDeveloper() { return !!(state.user?.isDeveloper || state.user?.role === "developer"); }
  function hasPlatformRole() { return !!state.user && (isDeveloper() || ["admin", "system_admin"].includes(state.user.role)); }
  function canOpenSeller() { return !!state.user && (["merchant","sales_manager","sales_employee","marketing_manager","marketing_employee","customer_service_manager","customer_service_employee","delivery_manager","delivery_employee"].includes(state.user.role) || !!state.user.primaryWorkspaceId); }
  function canOpenAdmin() { return hasPlatformRole() || !!state.user?.systemPermissions?.some((code) => ["accounts.view","accounts.review","system.admin.full"].includes(code)); }
  function canModerateProductReviews() { return false; }
  const PRODUCT_SUBCATEGORIES = {
    clothes: [
      ["women-dresses", "فساتين وملابس نسائية"],
      ["abayas", "عبايات وملابس تقليدية"],
      ["women-tops", "بلوزات وقمصان نسائية"],
      ["women-sets", "أطقم وملابس منزلية"],
      ["men-shirts", "قمصان وملابس رجالية"],
      ["men-trousers", "بناطيل رجالية"],
      ["men-jackets", "جاكيتات ومعاطف"],
      ["children", "ملابس أطفال ومواليد"],
    ],
    shoes: [
      ["women-shoes", "أحذية نسائية"],
      ["men-shoes", "أحذية رجالية"],
      ["boys-shoes", "أحذية أولاد"],
      ["girls-shoes", "أحذية بنات"],
      ["slippers", "نعال وشباشب"],
    ],
    bags: [
      ["handbags", "حقائب وشنط يد"],
      ["shoulder-bags", "حقائب كتف"],
      ["backpacks", "حقائب ظهر ومدرسية"],
      ["belt-bags", "حقائب خصر"],
      ["women-wallets", "محافظ وحقائب صغيرة"],
      ["travel-bags", "حقائب سفر"],
    ],
    furnishings: [
      ["home-furnishings", "مفروشات منزلية"],
      ["bedding", "أطقم مفارش وأسرّة"],
      ["bed-linen", "ملايات وأغطية"],
      ["curtains", "ستائر"],
      ["rugs-carpets", "سجاد وموكيت"],
      ["furniture", "أثاث منزلي"],
      ["sofas", "كنب ومجالس"],
      ["mattresses", "مراتب ومخدات"],
    ],
    home: [
      ["home-kitchen", "أدوات ومستلزمات المطبخ"],
      ["kitchen-tools", "أدوات الطبخ والتحضير"],
      ["kitchenware", "أواني وأدوات مطبخ"],
      ["tableware", "أدوات تقديم وسفرة"],
      ["home-decor", "ديكورات منزلية"],
      ["household", "مستلزمات منزلية عامة"],
      ["cleaning-supplies", "أدوات تنظيف"],
      ["storage-organization", "تخزين وتنظيم المنزل"],
    ],
    cosmetics: [
      ["health-beauty", "مستلزمات الجمال والعناية"],
      ["perfumes", "عطور"],
      ["makeup", "مكياج ومستحضرات تجميل"],
      ["skincare", "العناية بالبشرة"],
      ["haircare", "العناية بالشعر"],
    ],
    accessories: [
      ["accessories", "إكسسوارات عامة"],
      ["watches", "ساعات"],
      ["jewelry", "مجوهرات وحلي"],
    ],
  };

  function productSubcategoryOptions(category, selectedSlug = "") {
    const items = PRODUCT_SUBCATEGORIES[category] || [];
    const selected = items.some(([slug]) => slug === selectedSlug) ? selectedSlug : (items[0]?.[0] || "");
    return items.map(([slug, label]) => `<option value="${esc(slug)}" ${slug === selected ? "selected" : ""}>${esc(label)}</option>`).join("");
  }

  function updateProductSubcategories(form, category) {
    const select = form?.querySelector("#product-subcategory");
    if (!select) return;
    select.innerHTML = productSubcategoryOptions(category);
    applyTranslations(select);
  }

  function categoryName(id) {
    const names = { all: "كل المنتجات", clothes: "الملابس", shoes: "الأحذية", bags: "الحقائب والشنط", furnishings: "المفروشات والأثاث", home: "الأدوات المنزلية", cosmetics: "الجمال والعطور", accessories: "الإكسسوارات" };
    return names[id] || "المنتجات";
  }

  function syncHeader() {
    document.documentElement.lang = state.language;
    document.documentElement.dir = state.language === "ar" ? "rtl" : "ltr";
    document.getElementById("profile-label").textContent = state.user ? (state.user.name || (state.language === "ar" ? "حسابي" : "My account")) : (state.language === "ar" ? "دخول / حساب" : "Sign in / account");
    document.getElementById("global-search").placeholder = state.language === "ar" ? "ابحث عن ملابس، مفروشات، أحذية، أدوات منزلية، جمال..." : "Search fashion, home, shoes, bags, beauty...";
    document.querySelectorAll(".auth-nav").forEach((item) => item.style.display = state.user ? "" : "none");
    document.querySelectorAll(".seller-nav").forEach((item) => item.style.display = canOpenSeller() ? "" : "none");
    document.querySelectorAll(".admin-nav").forEach((item) => item.style.display = canOpenAdmin() ? "" : "none");
    document.getElementById("unread-count").textContent = state.unread ? String(state.unread) : "";
    document.getElementById("cart-count").textContent = String(currentCart().reduce((sum, item) => sum + Number(item.quantity || 0), 0));
  }

  function currentCart() {
    if (state.user) return state.cart;
    return state.guestCart;
  }

  async function loadSession() {
    if (!state.token) {
      if (state.refreshToken) {
        try {
          const data = await api("/api/auth", { method:"POST", body:{ action:"refresh", refreshToken:state.refreshToken } });
          setAuth(data);
          return;
        } catch { clearAuth(); return; }
      }
      return;
    }
    try {
      const data = await api("/api/auth");
      state.user = data.user || null;
      if (!state.user) clearAuth();
    } catch (error) {
      if (error.status === 401) clearAuth();
      else console.warn("Session check failed", error);
    }
  }

  async function loadProducts(scope = "public") {
    const query = new URLSearchParams();
    if (scope === "store") {
      query.set("scope","store");
      if (state.user?.primaryWorkspaceId) query.set("storeId",state.user.primaryWorkspaceId);
    } else {
      if (state.category !== "all") query.set("main", state.category);
      if (state.storeSlug) query.set("store", state.storeSlug);
      if (state.search.trim()) query.set("q", state.search.trim().slice(0, 100));
      if (state.subcategory) query.set("subcategory", state.subcategory);
    }
    const data = await api(`/api/products${query.size ? `?${query.toString()}` : ""}`);
    state.products = Array.isArray(data.products) ? data.products : [];
    if (scope !== "store") state.stores = Array.isArray(data.stores) ? data.stores : [];
  }

  async function loadSellerTeam() {
    if (!state.user?.primaryWorkspaceId) { state.storeTeam=[]; state.storeDelegationEnabled=false; return; }
    try {
      const [team,permissions]=await Promise.all([
        api("/api/team?storeId="+encodeURIComponent(state.user.primaryWorkspaceId)),
        api("/api/team?permissions=1"),
      ]);
      state.storeTeam=team.team || [];
      state.storeDelegationEnabled=!!team.delegationEnabled;
      state.teamPermissions=permissions.permissions || [];
    } catch (error) {
      state.storeTeam=[];
      state.storeDelegationEnabled=false;
      state.teamPermissions=[];
      state.teamLoadError=error.message || "تعذر تحميل فريق المتجر";
    }
  }

  async function loadShipments() {
    if (!state.user) { state.shipments=[]; return; }
    try {
      const result=await api("/api/shipments");
      state.shipments=result.shipments || [];
    } catch (error) {
      state.shipments=[];
      state.shipmentsLoadError=error.message || "تعذر تحميل الشحنات";
    }
  }

  async function loadReturns() {
    if (!state.user) return;
    try {
      const data=await api("/api/returns?catalog=1");
      state.returns=data.returns || [];
      state.returnReasons=data.reasons || [];
    } catch (error) {
      state.returns=[];
      state.returnReasons=[];
      console.warn("Return requests unavailable",error);
    }
  }

  async function loadPrivateData() {
    if (!state.user) return;
    const results = await Promise.allSettled([
      api("/api/cart"), api("/api/favorites"), api("/api/notifications"), api("/api/addresses"),
    ]);
    if (results[0].status === "fulfilled") state.cart = results[0].value.cart || [];
    if (results[1].status === "fulfilled") state.favoriteIds = results[1].value.favoriteIds || [];
    if (results[2].status === "fulfilled") {
      state.notifications = results[2].value.notifications || [];
      state.unread = Number(results[2].value.unread || 0);
    }
    if (results[3].status === "fulfilled") state.addresses = results[3].value.addresses || [];
    else state.addresses = [];
    syncHeader();
  }

  async function mergeGuestCart() {
    if (!state.user || !state.guestCart.length) return;
    const pending = [...state.guestCart];
    for (const item of pending) {
      try {
        await api("/api/cart", { method: "POST", body: { productId: item.productId, variantId: item.variantId || undefined, quantity: item.quantity, size: item.size || "", color: item.color || "" } });
      } catch (error) {
        console.warn("Guest cart item could not be merged", error);
      }
    }
    state.guestCart = [];
    localStorage.removeItem(GUEST_CART_KEY);
    await refreshCart();
  }

  async function refreshCart() {
    if (state.user) {
      const data = await api("/api/cart");
      state.cart = data.cart || [];
    }
    syncHeader();
  }

  async function refreshOrders(seller = false) {
    if (!state.user) return;
    const data = await api(seller ? "/api/orders?scope=seller" : "/api/orders");
    if (seller) state.sellerOrders = data.orders || [];
    else state.orders = data.orders || [];
  }

  async function loadInventoryDiscrepancies() {
    state.inventoryReportError = "";
    if (!state.user?.primaryWorkspaceId) {
      state.inventoryDiscrepancies = [];
      return;
    }
    const permissions = state.user?.permissions || [];
    if (!isDeveloper() && !permissions.includes("inventory.view") && !permissions.includes("inventory.manage")) {
      state.inventoryDiscrepancies = [];
      return;
    }
    try {
      const query = new URLSearchParams({
        inventoryReport: "1",
        workspaceId: state.user.primaryWorkspaceId,
      });
      const result = await api(`/api/products?${query.toString()}`);
      state.inventoryDiscrepancies = Array.isArray(result.discrepancies) ? result.discrepancies : [];
    } catch (error) {
      state.inventoryDiscrepancies = [];
      state.inventoryReportError = error.message || "تعذر تحميل تقرير فروقات المخزون";
    }
  }

  async function loadAdminReviews() {
    if (!canModerateProductReviews()) {
      state.adminReviews = null;
      return;
    }
    try {
      state.adminReviews = await api("/api/admin?reviews=1");
    } catch (error) {
      state.adminReviews = { pendingCount: 0, reviews: [], error: error.message || "تعذر تحميل قائمة التقييمات" };
    }
  }

  async function openRoute(route) {
    state.route = route;
    state.product = null;
    modalRoot.innerHTML = "";
    document.querySelectorAll(".nav-item[data-route]").forEach((item) => item.classList.toggle("active", item.dataset.route === route));
    try {
      if (["home", "stores", "offers"].includes(route)) {
        state.storeSlug = route === "stores" ? "" : state.storeSlug;
        if (route !== "home" && route !== "offers") state.category = "all";
        await loadProducts();
      } else if (route === "favorites") {
        if (!state.user) return showLogin();
        await Promise.all([loadProducts(), loadPrivateData()]);
      } else if (route === "cart") {
        if (state.user) await refreshCart();
      } else if (route === "orders") {
        if (!state.user) return showLogin();
        await Promise.all([refreshOrders(false),loadReturns()]);
      } else if (route === "shipments") {
        if (!state.user) return showLogin();
        await loadShipments();
      } else if (route === "seller") {
        if (!state.user) return showLogin();
        await Promise.all([loadProducts("store"), refreshOrders(true), loadInventoryDiscrepancies(), loadSellerTeam()]);
      } else if (route === "admin") {
        if (!state.user) return showLogin();
        state.admin = await api("/api/admin");
        state.adminReviews = null;
      } else if (route === "notifications") {
        if (!state.user) return showLogin();
        const data = await api("/api/notifications");
        state.notifications = data.notifications || [];
        state.unread = Number(data.unread || 0);
      }
      render();
    } catch (error) {
      renderError(error.message);
    }
  }

  function filteredProducts(list = state.products) {
    const query = state.search.trim().toLowerCase();
    let result = [...list];
    if (query) result = result.filter((p) => [p.title, p.description, p.nameEn, p.descriptionEn, p.brand, p.storeName, p.categoryName].join(" ").toLowerCase().includes(query));
    if (state.subcategory) result = result.filter((p) => p.categorySlug === state.subcategory);
    if (state.route === "offers") result = result.filter((p) => Number(p.oldPrice || 0) > Number(p.price || 0));
    if (state.route === "favorites") result = result.filter((p) => state.favoriteIds.includes(p.id));
    const sorters = {
      newest: (a, b) => (Date.parse(b.createdAt || "") || 0) - (Date.parse(a.createdAt || "") || 0),
      "price-low": (a, b) => Number(a.price || 0) - Number(b.price || 0),
      "price-high": (a, b) => Number(b.price || 0) - Number(a.price || 0),
      rating: (a, b) => Number(b.rating || 0) - Number(a.rating || 0),
      popular: (a, b) => Number(b.sales || 0) - Number(a.sales || 0),
    };
    result.sort(sorters[state.sortBy] || sorters.newest);
    return result;
  }

  function renderProductCard(product) {
    const liked = state.favoriteIds.includes(product.id);
    const image = product.imageUrl ? `<img class="product-image" data-action="product" data-id="${esc(product.id)}" src="${esc(product.imageUrl)}" alt="${esc(product.title)}" loading="lazy">` : `<div class="product-image-fallback" data-action="product" data-id="${esc(product.id)}">◇</div>`;
    const offer = Number(product.oldPrice || 0) > Number(product.price || 0);
    return `<article class="product-card">
      <div style="position:relative">${image}${offer ? `<span class="product-badge">عرض خاص</span>` : ""}<button class="heart-btn ${liked ? "active" : ""}" data-action="favorite" data-id="${esc(product.id)}" title="المفضلة">${liked ? "♥" : "♡"}</button></div>
      <div class="product-info"><div class="product-meta"><span>${esc(product.categoryName || categoryName(product.category))}</span><span>${Number(product.rating || 0) > 0 ? `★ ${Number(product.rating).toFixed(1)}` : "جديد"}</span></div>
      <h3>${esc(product.title)}</h3><div class="product-store">${esc(product.storeName || "متجر سوق ستايل")}</div>
      <div class="price-row"><span class="price">${money(product.price)}</span>${offer ? `<span class="old-price">${money(product.oldPrice)}</span>` : ""}</div>
      <div class="card-actions"><button class="btn" data-action="product" data-id="${esc(product.id)}">التفاصيل</button><button class="btn soft" data-action="quick-add" data-id="${esc(product.id)}">أضف للسلة</button></div></div>
    </article>`;
  }

  function renderProductGrid(products, emptyText = "لا توجد منتجات متاحة حالياً.") {
    if (!products.length) return `<div class="empty-state"><div style="font-size:30px">◇</div><strong>${esc(emptyText)}</strong><p>ستظهر المنتجات الجديدة هنا عند نشرها من المتاجر المعتمدة.</p></div>`;
    return `<div class="product-grid">${products.map(renderProductCard).join("")}</div>`;
  }

  function renderStores(stores = state.stores) {
    if (!stores.length) return `<div class="empty-state"><strong>لا توجد متاجر نشطة للعرض الآن</strong><p>يمكنك العودة لاحقاً للاطلاع على المتاجر الجديدة.</p></div>`;
    return `<div class="store-grid">${stores.map((store) => `<article class="store-card" data-action="open-store" data-slug="${esc(store.slug || "")}" data-id="${esc(store.id)}"><div class="store-avatar">${esc((store.name || "س").slice(0,1))}</div><div><h3>${esc(store.name)}</h3><p>${esc(store.city || "متجر معتمد")} · ${Number(store.productCount || 0)} منتج</p></div><span class="store-arrow">←</span></article>`).join("")}</div>`;
  }

  function renderHome() {
    const products = filteredProducts();
    const categories = [
      ["all", "الكل"], ["clothes", "ملابس"], ["shoes", "أحذية"], ["bags", "حقائب وشنط"],
      ["furnishings", "مفروشات وأثاث"], ["home", "أدوات منزلية"], ["cosmetics", "عطور وجمال"], ["accessories", "إكسسوارات"],
    ];
    const subcategories = PRODUCT_SUBCATEGORIES[state.category] || [];
    const subcategoryBar = subcategories.length ? `<div class="category-row subcategory-row" aria-label="التصنيفات الفرعية"><button type="button" class="category-chip ${state.subcategory === "" ? "active" : ""}" data-action="subcategory" data-subcategory="">كل التصنيفات</button>${subcategories.map(([slug, label]) => `<button type="button" class="category-chip ${state.subcategory === slug ? "active" : ""}" data-action="subcategory" data-subcategory="${esc(slug)}">${esc(label)}</button>`).join("")}</div>` : "";
    return `<section class="hero"><div class="hero-copy"><span class="eyebrow">SOUQ STYLE · YOUR EVERYDAY STYLE</span><h1>اكتشف أسلوبك،<br>وتسوّق بثقة.</h1><p>وجهتك للملابس والمفروشات والأحذية والحقائب والأدوات المنزلية والإكسسوارات ومنتجات الجمال في سوق واحد.</p><div class="hero-actions"><button class="btn light" data-action="scroll-products">اكتشف المنتجات</button><button class="btn" data-route="stores">تصفّح المتاجر</button></div></div><div class="hero-art"><img src="https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=750&q=85" alt="تسوق الأزياء"><div class="hero-stamp">اختيارات<br>تليق بك</div></div></section>
      <section class="benefits"><div class="benefit"><i>◇</i><div><b>متاجر ومنتجات متنوعة</b><small>تصفح خيارات مختلفة في مكان واحد</small></div></div><div class="benefit"><i>✓</i><div><b>تجربة شراء منظمة</b><small>متابعة طلبك من الحساب</small></div></div><div class="benefit"><i>♧</i><div><b>توصيل مجاني ابتداءً من 8,000 ر.ي</b><small>وفق شروط المتجر والمنطقة</small></div></div></section>
      <section id="products-section"><div class="section-head"><div><span class="section-kicker">SHOP BY CATEGORY</span><h2>تسوّق حسب الفئة</h2></div></div><div class="category-row">${categories.map(([id,label])=>`<button class="category-chip ${state.category===id?"active":""}" data-action="category" data-category="${id}">${label}</button>`).join("")}</div>
      ${subcategoryBar}<div class="section-head"><div><span class="section-kicker">CURATED FOR YOU</span><h2>${esc(categoryName(state.category))}</h2><p>${products.length} منتج متاح للعرض</p></div><div class="catalog-toolbar"><label class="catalog-sort-control" for="catalog-sort"><span>ترتيب حسب</span><select id="catalog-sort" aria-label="ترتيب المنتجات"><option value="newest" ${state.sortBy==="newest"?"selected":""}>الأحدث</option><option value="price-low" ${state.sortBy==="price-low"?"selected":""}>الأقل سعراً</option><option value="price-high" ${state.sortBy==="price-high"?"selected":""}>الأعلى سعراً</option><option value="rating" ${state.sortBy==="rating"?"selected":""}>الأعلى تقييماً</option><option value="popular" ${state.sortBy==="popular"?"selected":""}>الأكثر مبيعاً</option></select></label><button class="text-link" data-route="offers">شاهد العروض ←</button></div></div>${renderProductGrid(products)}</section>
      <section><div class="section-head"><div><span class="section-kicker">OUR SELLERS</span><h2>متاجر مميزة</h2></div><button class="text-link" data-route="stores">كل المتاجر ←</button></div>${renderStores(state.stores.slice(0,6))}</section>`;
  }

  function renderOrders(list, seller = false) {
    if (!list.length) return `<div class="empty-state"><div style="font-size:30px">▣</div><strong>لا توجد طلبات بعد</strong><p>${seller ? "ستظهر طلبات متجرك هنا عند استلام طلب جديد." : "ستظهر طلبات الشراء التي قمت بها هنا."}</p></div>`;
    const labels = { awaiting_confirmation:"قيد الانتظار", confirmed:"تم التأكيد", shipped:"تم الشحن", delivered:"تم التوصيل", cancelled:"ملغي" };
    const nextStatus = { awaiting_confirmation:["confirmed","cancelled"], confirmed:["shipped","cancelled"], shipped:["delivered"] };
    return list.map((order) => {
      const items=(order.items||[]);
      const returnedItems=new Set((state.returns||[]).filter(r=>r.orderId===order.id).map(r=>r.orderItemId));
      const paymentAction=!seller && order.requiresPaymentProof
        ? `<button class="btn soft small" data-action="submit-payment-proof" data-order-id="${esc(order.id)}">إرسال إثبات التحويل</button>` : "";
      const returnActions=!seller && order.status==="delivered"
        ? items.filter(i=>!returnedItems.has(i.id)).map(i=>`<button class="btn outline small" data-action="request-return" data-order-id="${esc(order.id)}" data-item-id="${esc(i.id)}">طلب إرجاع: ${esc(i.title)}</button>`).join("")
        : "";
      const paymentStatus=order.paymentMethod==="cash_on_delivery" ? "الدفع عند الاستلام" : (order.paymentStatus==="paid" ? "تم اعتماد الدفع" : order.paymentProofSubmitted ? "الإثبات قيد المراجعة" : "بانتظار إثبات الدفع");
      return `<article class="order-card"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><h3>طلب ${esc(order.orderNumber || order.id)}</h3><span class="status-pill ${order.status==="delivered"?"ok":order.status==="cancelled"?"no":"pending"}">${esc(labels[order.status] || order.status)}</span></div><p>${dateLabel(order.createdAt)} · ${esc(order.city || "")} · ${money(order.total)}</p><p>${items.map((i)=>`${esc(i.title)} × ${Number(i.quantity||1)}`).join("، ")}</p><small class="muted">${esc(paymentStatus)}</small>${seller && nextStatus[order.status]?.length ? `<div class="request-actions">${nextStatus[order.status].map(status=>`<button class="btn small ${status==="cancelled"?"danger":"soft"}" data-action="order-status" data-id="${esc(order.id)}" data-status="${status}">${esc(labels[status])}</button>`).join("")}</div>` : ""}${paymentAction || returnActions ? `<div class="request-actions">${paymentAction}${returnActions}</div>` : ""}</article>`;
    }).join("");
  }

  function renderShipments() {
    if (!state.shipments.length) return '<div class="empty-state"><strong>لا توجد شحنات ظاهرة لهذا الحساب</strong><p>ستظهر هنا الشحنات التي تخص طلباتك أو المسندة إلى حسابك.</p></div>';
    const labels={pending:"بانتظار التجهيز",packed:"جاهزة للشحن",shipped:"تم الشحن",delivered:"تم التسليم",returned:"مرتجعة"};
    return state.shipments.map(s=>{
      const next=s.status==="pending"?["packed"]:s.status==="packed"?["shipped"]:s.status==="shipped"?["delivered"]:[];
      const isManager=(state.user?.permissions||[]).includes("shipments.manage") || (state.user?.storeAccess||[]).some(x=>x.isOwner);
      const tracking=s.trackingNo?'<p>رقم التتبع: '+esc(s.trackingNo)+'</p>':"";
      const actions=next.length?'<div class="request-actions">'+next.map(status=>'<button class="btn small soft" data-action="shipment-status" data-id="'+esc(s.id)+'" data-status="'+status+'">'+esc(labels[status])+'</button>').join("")+'</div>':"";
      const meta=isManager?'<small class="muted">الناقل: '+esc(s.carrier||"—")+' · التسليم المتوقع: '+esc(s.estimatedDelivery||"—")+'</small>':"";
      return '<article class="order-card"><div class="section-head"><div><strong>شحنة الطلب '+esc(s.orderNumber||s.orderId)+'</strong><p>'+esc(s.address||"")+' · '+esc(s.phone||"")+'</p></div><span class="status-pill '+(s.status==="delivered"?"ok":"pending")+'">'+esc(labels[s.status]||s.status)+'</span></div>'+tracking+meta+'<p>الرسوم: '+money(s.fee)+' · '+money(s.total)+'</p><p>'+((s.items||[]).map(i=>esc(i.title)+" × "+Number(i.quantity||1)).join("، "))+'</p>'+actions+'</article>';
    }).join("");
  }

  function renderReturns() {
    if (!state.returns.length) return "";
    const labels={requested:"جديد",approved:"مقبول",rejected:"مرفوض",received:"تم الاستلام",refunded:"تم الاسترداد"};
    return `<section class="panel"><div class="section-head"><div><span class="section-kicker">RETURNS</span><h2>طلبات الإرجاع</h2></div></div>${state.returns.map(r=>`<article class="address-card"><strong>طلب ${esc(r.orderId)}</strong><p>${esc(r.reasonCode)} · ${esc(r.details||"")}</p><span class="status-pill ${r.status==="refunded"?"ok":r.status==="rejected"?"no":"pending"}">${esc(labels[r.status]||r.status)}</span></article>`).join("")}</section>`;
  }

  function renderCart() {
    const items = currentCart();
    const pendingGuestItems = state.user ? state.guestCart : [];
    if (!items.length && !pendingGuestItems.length) return `<div class="page-title"><span class="section-kicker">YOUR BAG</span><h1>سلة التسوق</h1></div><div class="empty-state"><div style="font-size:34px">▣</div><strong>سلتك فارغة حالياً</strong><p>تصفح المنتجات وأضف ما يناسبك إلى السلة.</p><button class="btn" data-route="home">ابدأ التسوق</button></div>`;
    const total = items.reduce((sum,item)=>sum+Number(item.product?.price||0)*Number(item.quantity||1),0);
    const pendingMarkup = pendingGuestItems.length
      ? `<section class="panel"><div class="section-head"><div><span class="section-kicker">LOCAL ITEMS</span><h2>عناصر محفوظة على هذا الجهاز</h2></div><button class="btn soft small" data-action="retry-guest-cart">إعادة محاولة الدمج</button></div><div class="notice">بعض العناصر لم تنتقل إلى سلة حسابك بسبب انقطاع الاتصال أو عدم توفر الخيار. بقيت محفوظة محلياً ولن تُحذف تلقائياً.</div>${pendingGuestItems.map((item)=>`<div class="cart-line"><img src="${esc(item.product?.imageUrl||"")}" alt=""><div><h3>${esc(item.product?.title||"منتج محفوظ")}</h3><p>${esc(item.product?.storeName||"")}</p><p>${item.size?`المقاس: ${esc(item.size)} · `:""}${item.color?`اللون: ${esc(item.color)}`:""}</p><div class="qty-control"><button data-action="cart-qty" data-id="${esc(item.guestId)}" data-delta="-1">−</button><b>${Number(item.quantity||1)}</b><button data-action="cart-qty" data-id="${esc(item.guestId)}" data-delta="1">+</button><button class="text-link" data-action="cart-remove" data-id="${esc(item.guestId)}">إزالة</button></div></div><strong class="price">${money(Number(item.product?.price||0)*Number(item.quantity||1))}</strong></div>`).join("")}</section>`
      : "";
    const serverMarkup = items.length
      ? `<section class="panel">${items.map((item)=>`<div class="cart-line"><img src="${esc(item.product?.imageUrl||"")}" alt=""><div><h3>${esc(item.product?.title||"منتج")}</h3><p>${esc(item.product?.storeName||"")}</p><p>${item.size?`المقاس: ${esc(item.size)} · `:""}${item.color?`اللون: ${esc(item.color)}`:""}</p><div class="qty-control"><button data-action="cart-qty" data-id="${esc(item.id||item.guestId)}" data-delta="-1">−</button><b>${Number(item.quantity||1)}</b><button data-action="cart-qty" data-id="${esc(item.id||item.guestId)}" data-delta="1">+</button><button class="text-link" data-action="cart-remove" data-id="${esc(item.id||item.guestId)}">إزالة</button></div></div><strong class="price">${money(Number(item.product?.price||0)*Number(item.quantity||1))}</strong></div>`).join("")}</section>`
      : "";
    const summaryMarkup = items.length
      ? `<div class="cart-summary"><div class="summary-row"><span>إجمالي المنتجات</span><b>${money(total)}</b></div><div class="summary-row"><span>رسوم التوصيل</span><span class="muted">تُحسب حسب المدينة والمنطقة</span></div><div class="summary-row"><span>التوصيل المجاني</span><span>${total>=8000?"يُحسب عند إتمام الطلب وفق منطقة المتجر":"ابتداءً من 8,000 ر.ي"}</span></div><div class="summary-row total"><span>المجموع قبل التوصيل</span><b>${money(total)}</b></div><button class="btn" style="width:100%;margin-top:12px" data-action="show-checkout">إتمام الطلب</button></div>`
      : pendingGuestItems.length
        ? `<div class="notice">لا يمكن إتمام الطلب بالعناصر المحفوظة محلياً قبل دمجها في سلة الحساب. أعد محاولة الدمج بعد التأكد من الاتصال.</div>`
        : "";
    return `<div class="page-title"><span class="section-kicker">YOUR BAG</span><h1>سلة التسوق</h1><p>${items.length} عنصر في سلة الحساب${pendingGuestItems.length ? ` · ${pendingGuestItems.length} عنصر محفوظ محلياً` : ""}</p></div>${pendingMarkup}${serverMarkup}${summaryMarkup}`;
  }

  function renderAddressBook() {
    const addresses = Array.isArray(state.addresses) ? state.addresses : [];
    const hasDefault = addresses.some((address) => address.isDefault);
    const defaultHint = addresses.length && !hasDefault ? '<div class="notice">لم يتم تعيين عنوان افتراضي لهذا الحساب بعد. اختر «تعيين افتراضي» لأحد العناوين ليُعبّأ تلقائياً عند الشراء.</div>' : "";
    const rows = addresses.length ? addresses.map((address) => `<article class="address-card">
      <div class="address-card-heading"><strong>${esc(address.recipientName)}</strong>${address.isDefault ? '<span class="status-pill ok">العنوان الافتراضي</span>' : ""}</div>
      <p>${esc(address.phone)} · ${esc(address.city)}${address.district ? " · " + esc(address.district) : ""}</p>
      <p>${esc(address.addressLine)}${address.landmark ? " · " + esc(address.landmark) : ""}</p>
      <div class="request-actions">${!address.isDefault ? `<button class="btn soft small" data-action="set-default-address" data-id="${esc(address.id)}">تعيين افتراضي</button>` : ""}<button class="btn outline small" data-action="edit-address" data-id="${esc(address.id)}">تعديل</button><button class="btn danger small" data-action="delete-address" data-id="${esc(address.id)}">حذف</button></div>
    </article>`).join("") : '<div class="empty-state"><strong>لا توجد عناوين محفوظة بعد</strong><p>أضف عنوان منزلك أو عملك لتسهيل إتمام الطلبات القادمة.</p></div>';
    return `<section class="panel"><div class="section-head"><div><span class="section-kicker">DELIVERY ADDRESSES</span><h2>عناوين التوصيل</h2><p>عناوينك خاصة بحسابك ولا تظهر للمستخدمين الآخرين.</p></div><button class="btn small" data-action="add-address">إضافة عنوان</button></div>${defaultHint}${rows}</section>`;
  }

  function showAddressForm(address = null) {
    const editing = !!address;
    modal(editing ? "تعديل عنوان التوصيل" : "إضافة عنوان توصيل", `<form id="address-form" class="form-grid">
      <input type="hidden" name="id" value="${esc(address?.id || "")}">
      <div class="field full"><label>اسم المستلم</label><input name="recipientName" required minlength="2" maxlength="100" value="${esc(address?.recipientName || state.user?.name || "")}"></div>
      <div class="field full"><label>رقم الهاتف مع مفتاح الدولة</label><input name="phone" type="tel" inputmode="tel" required maxlength="25" value="${esc(address?.phone || state.user?.phone || "")}"></div>
      <div class="field"><label>المدينة</label><input name="city" required minlength="2" maxlength="80" value="${esc(address?.city || "")}" placeholder="صنعاء، عدن، جدة..."></div>
      <div class="field"><label>الحي / المنطقة</label><input name="district" maxlength="100" value="${esc(address?.district || "")}"></div>
      <div class="field full"><label>العنوان بالتفصيل</label><input name="addressLine" required minlength="3" maxlength="300" value="${esc(address?.addressLine || "")}" placeholder="الشارع، الحي، رقم المنزل أو الشقة"></div>
      <div class="field full"><label>علامة مميزة (اختياري)</label><input name="landmark" maxlength="200" value="${esc(address?.landmark || "")}" placeholder="بجوار المسجد أو المتجر..."></div>
      <div class="field full"><label class="inline-check"><input name="isDefault" type="checkbox" value="true" ${address?.isDefault || !editing ? "checked" : ""}> اجعل هذا العنوان الافتراضي</label></div>
      <div class="field full"><button class="btn" type="submit">${editing ? "حفظ التعديلات" : "حفظ العنوان"}</button></div>
    </form>`);
  }

  function renderSystemAdminAssignment() {
    if (!isDeveloper()) return "";
    const users=Array.isArray(state.admin?.users)?state.admin.users:[];
    const grants=Array.isArray(state.admin?.platformGrants)?state.admin.platformGrants:[];
    const rows=users
      .filter(user=>!user.isDeveloper && user.status==="active" && (user.isVerified || user.emailVerified) && user.id!==state.user?.id)
      .map(user=>{
        const enabled=grants.some(grant=>grant.userId===user.id && grant.permissionCode==="system.admin.full");
        return '<tr><td><strong>'+esc(user.name||user.fullName||"مستخدم")+'</strong><small class="muted">'+esc(user.email||"")+'</small></td>' +
          '<td>'+esc(user.role||user.rawRole||"")+'</td>' +
          '<td><span class="status-pill '+(enabled?"ok":"pending")+'">'+(enabled?"مدير نظام كامل":"حساب عادي")+'</span></td>' +
          '<td><button class="btn small '+(enabled?"danger":"soft")+'" data-action="set-system-admin" data-user-id="'+esc(user.id)+'" data-enabled="'+(enabled?"false":"true")+'">'+(enabled?"سحب صلاحيات مدير النظام":"تعيين مدير نظام")+'</button></td></tr>';
      }).join("");
    return '<section class="panel"><div class="section-head"><div><span class="section-kicker">SYSTEM ADMINISTRATORS</span><h2>إدارة مديري النظام</h2><p>هذه الإدارة متاحة للمطوّر فقط. الحساب المستهدف يجب أن يكون نشطاً وبريده موثقاً.</p></div>' +
      '<button class="btn outline small" data-action="load-system-admins">تحديث الحسابات</button></div>' +
      (state.admin ? '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>الحساب</th><th>الدور</th><th>الصلاحية</th><th>الإجراء</th></tr></thead><tbody>'+(rows||'<tr><td colspan="4">لا توجد حسابات مؤهلة حالياً.</td></tr>')+'</tbody></table></div>' : '<p class="muted">اضغط تحديث الحسابات لتحميل القائمة المؤهلة.</p>')+
      '</section>';
  }

  function renderAccount() {
    if (!state.user) return `<div class="page-title"><span class="section-kicker">MY ACCOUNT</span><h1>حسابك في سوق ستايل</h1><p>سجّل الدخول لمتابعة طلباتك وإدارة مفضلاتك.</p></div><div class="panel" style="max-width:560px;margin:auto"><h2>مرحباً بك</h2><p>يمكنك الدخول إلى حسابك أو إنشاء حساب جديد للشراء ومتابعة الطلبات.</p><div class="form-actions"><button class="btn" data-action="login">تسجيل الدخول</button><button class="btn outline" data-action="signup">إنشاء حساب</button></div></div>`;
    const pending = state.user.accountStatus === "pending";
    const avatar = state.user.avatarUrl
      ? `<img src="${esc(state.user.avatarUrl)}" alt="الصورة الشخصية" style="width:76px;height:76px;border-radius:50%;object-fit:cover;border:2px solid var(--line)">`
      : `<div class="profile-avatar">${esc((state.user.name||"م").slice(0,1))}</div>`;
    return `<div class="page-title"><span class="section-kicker">MY ACCOUNT</span><h1>حسابي</h1><p>بياناتك وأمان حسابك وتفضيلاتك في سوق ستايل.</p></div>
      <section class="panel"><div class="profile-card">${avatar}<div class="profile-details"><h2>${esc(state.user.name)}</h2><p>${esc(state.user.email)} · ${esc(roleLabel())}</p><p>${esc(state.user.phone||"")}</p><small class="muted">${state.user.emailVerified?"البريد الإلكتروني موثّق":"البريد الإلكتروني بانتظار التحقق"}</small></div><button class="btn outline small" style="margin-inline-start:auto" data-action="logout">تسجيل الخروج</button></div>${pending?`<div class="notice">حسابك بانتظار مراجعة الإدارة. ستتم إتاحة عمليات الحساب والمتجر بعد اعتماد الطلب.</div>`:""}</section>
      <div class="stats-grid"><div class="stat-card"><small>نوع الحساب</small><strong style="font-size:16px">${esc(roleLabel())}</strong></div><div class="stat-card"><small>المتجر المرتبط</small><strong style="font-size:14px">${esc(state.user.storeName||"—")}</strong></div></div>
      <section class="panel"><h2>البيانات الأساسية</h2><form id="profile-form" class="form-grid">
        <div class="field full"><label>الاسم الكامل</label><input name="fullName" required minlength="2" maxlength="120" value="${esc(state.user.name||"")}"></div>
        <div class="field full"><label>البريد الإلكتروني</label><input value="${esc(state.user.email||"")}" disabled><small class="muted">تغيير البريد يتطلب مسار تحقق مستقل لحماية الحساب.</small></div>
        <div class="field"><label>رقم الهاتف</label><input name="phone" type="tel" required minlength="8" maxlength="24" value="${esc(state.user.phone||"")}"></div>
        <div class="field"><label>لغة الحساب</label><select name="preferredLanguage"><option value="ar" ${state.user.preferredLanguage==="ar"?"selected":""}>العربية</option><option value="en" ${state.user.preferredLanguage==="en"?"selected":""}>English</option></select></div>
        <div class="field"><label>المحافظة</label><input name="governorateCode" maxlength="40" value="${esc(state.user.governorateCode||"")}"></div>
        <div class="field"><label>النوع (اختياري)</label><select name="genderCode"><option value="">غير محدد</option><option value="male" ${state.user.genderCode==="male"?"selected":""}>ذكر</option><option value="female" ${state.user.genderCode==="female"?"selected":""}>أنثى</option></select></div>
        <div class="field"><label>نسق العرض</label><select name="preferredTheme"><option value="teal" ${state.user.preferredTheme==="teal"?"selected":""}>فيروزي</option><option value="rose" ${state.user.preferredTheme==="rose"?"selected":""}>وردي</option><option value="blue" ${state.user.preferredTheme==="blue"?"selected":""}>أزرق</option><option value="gold" ${state.user.preferredTheme==="gold"?"selected":""}>ذهبي</option><option value="dark" ${state.user.preferredTheme==="dark"?"selected":""}>داكن</option></select></div>
        <div class="field full"><button class="btn" type="submit">حفظ البيانات الأساسية</button></div>
      </form></section>
      <section class="panel"><h2>الصورة الشخصية</h2><p class="muted">اختر صورة من الهاتف. الصور الخاصة لا يطّلع عليها إلا صاحب الحساب والمخولون إدارياً.</p><form id="avatar-form" class="form-grid"><div class="field full"><input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" required><small class="muted">JPG أو PNG أو WebP، بحد أقصى 3 ميجابايت.</small></div><div class="field full"><button class="btn" type="submit">رفع وتحديث الصورة</button></div></form></section>
      <section class="panel"><h2>تغيير كلمة المرور</h2><p class="muted">استخدم كلمة مرور قوية وفريدة لا تقل عن 10 أحرف.</p><form id="password-form" class="form-grid">
        <div class="field"><label>كلمة المرور الجديدة</label><input name="newPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></div>
        <div class="field"><label>تأكيد كلمة المرور</label><input name="confirmPassword" type="password" autocomplete="new-password" minlength="10" maxlength="128" required></div>
        <div class="field full"><button class="btn" type="submit">تحديث كلمة المرور</button></div>
      </form></section>
      <section class="panel"><h2>اختصارات الحساب</h2><div class="form-actions"><button class="btn soft" data-route="orders">طلباتي</button><button class="btn soft" data-route="cart">سلة التسوق</button><button class="btn soft" data-route="favorites">المفضلة</button><button class="btn soft" data-route="notifications">الإشعارات</button><button class="btn soft" data-route="stores">تصفّح المتاجر</button>${canOpenSeller()?`<button class="btn soft" data-route="seller">مساحة المتجر</button>`:""}${canOpenAdmin()?`<button class="btn soft" data-route="admin">لوحة الإدارة</button>`:""}</div></section>
      ${renderAddressBook()}
      ${renderSystemAdminAssignment()}
      ${["delivery_manager","delivery_employee"].includes(state.user.role)?`<section class="panel"><h2>التوصيل والشحنات</h2><button class="btn" data-route="shipments">فتح لوحة الشحنات</button></section>`:""}
      ${state.user.role==="merchant" && state.user.accountStatus==="active" && !state.user.primaryWorkspaceId?`<section class="panel"><h2>حساب التاجر معتمد</h2><p>أنشئ متجرك الآن لإضافة المنتجات وتكوين فريق العمل وإدارة الطلبات.</p><button class="btn" data-action="create-store">إنشاء المتجر</button></section>`:""}
      ${state.user.role==="customer" && state.user.accountStatus==="active"?`<section class="panel"><h2>هل ترغب بفتح متجرك؟</h2><p>أرسل طلب فتح متجر. تبدأ فترة التجربة المجانية لمدة شهر بعد اعتماد المتجر.</p><button class="btn" data-action="request-store">طلب فتح متجر</button></section>`:""}`;
  }

  function showProductEditor(product) {
    if (!product) return;
    const category = product.category || "clothes";
    const subcategories = PRODUCT_SUBCATEGORIES[category] || PRODUCT_SUBCATEGORIES.clothes;
    const categoryOptions = Object.entries({
      clothes: "ملابس وأزياء",
      shoes: "أحذية",
      bags: "حقائب وشنط",
      furnishings: "مفروشات وأثاث",
      home: "أدوات منزلية",
      cosmetics: "جمال وعطور",
      accessories: "إكسسوارات",
    }).map(([value,label]) =>
      '<option value="' + esc(value) + '"' + (value === category ? " selected" : "") + '>' + esc(label) + '</option>'
    ).join("");
    const subcategoryOptions = subcategories.map(([slug,label]) =>
      '<option value="' + esc(slug) + '"' + (slug === product.categorySlug ? " selected" : "") + '>' + esc(label) + '</option>'
    ).join("");
    const variantsText = (product.variants || []).map(v => [
      v.sizeLabel || "-",
      v.colorLabel || "-",
      Number(v.stockQuantity || 0),
      v.colorHex || "",
      v.sku || "",
      v.barcode || "",
      v.priceOverride === null || v.priceOverride === undefined ? "" : v.priceOverride,
    ].join(" | ")).join("\n");
    const html =
      '<form id="product-edit-form" class="form-grid">' +
      '<input type="hidden" name="id" value="' + esc(product.id) + '">' +
      '<div class="field full"><label>اسم المنتج</label><input name="title" required maxlength="150" value="' + esc(product.title || "") + '"></div>' +
      '<div class="field"><label>الاسم بالإنجليزية</label><input name="nameEn" maxlength="150" value="' + esc(product.nameEn || "") + '"></div>' +
      '<div class="field"><label>العلامة التجارية</label><input name="brand" maxlength="120" value="' + esc(product.brand || "") + '"></div>' +
      '<div class="field"><label>رمز SKU</label><input name="sku" maxlength="100" value="' + esc(product.sku || "") + '"></div>' +
      '<div class="field"><label>الباركود</label><input name="barcode" maxlength="100" value="' + esc(product.barcode || "") + '"></div>' +
      '<div class="field"><label>الفئة</label><select name="genderCode"><option value="unisex"' + ((product.genderCode || "unisex")==="unisex"?" selected":"") + '>للجنسين</option><option value="male"' + (product.genderCode==="male"?" selected":"") + '>رجالي</option><option value="female"' + (product.genderCode==="female"?" selected":"") + '>نسائي</option></select></div>' +
      '<div class="field"><label>الفئة العمرية</label><select name="ageGroupCode"><option value="">غير محددة</option><option value="adult"' + (product.ageGroupCode==="adult"?" selected":"") + '>بالغون</option><option value="teen"' + (product.ageGroupCode==="teen"?" selected":"") + '>مراهقون</option><option value="child"' + (product.ageGroupCode==="child"?" selected":"") + '>أطفال</option><option value="baby"' + (product.ageGroupCode==="baby"?" selected":"") + '>رضّع</option></select></div>' +
      '<div class="field"><label>الخامة</label><input name="material" maxlength="120" value="' + esc(product.material || "") + '"></div>' +
      '<div class="field"><label>حد تنبيه المخزون المنخفض</label><input name="lowStockThreshold" type="number" min="0" value="' + Number(product.lowStockThreshold ?? 3) + '"></div>' +
      '<div class="field full"><label>وسوم البحث (افصل بينها بفواصل)</label><input name="tags" maxlength="500" value="' + esc((product.tags || []).join(", ")) + '"></div>' +
      '<div class="field"><label>السعر الحالي</label><input name="price" type="number" min="1" required value="' + Number(product.price || 0) + '"></div>' +
      '<div class="field"><label>السعر قبل الخصم</label><input name="oldPrice" type="number" min="0" value="' + (product.oldPrice === null || product.oldPrice === undefined ? "" : Number(product.oldPrice)) + '"></div>' +
      '<div class="field"><label>المخزون العام</label><input name="stock" type="number" min="0" value="' + Number(product.stock || 0) + '"></div>' +
      '<div class="field"><label>التصنيف</label><select id="edit-product-category" name="category">' + categoryOptions + '</select></div>' +
      '<div class="field"><label>التصنيف الفرعي</label><select id="edit-product-subcategory" name="categorySlug">' + subcategoryOptions + '</select></div>' +
      '<div class="field full"><label>صور جديدة من الهاتف (اختياري)</label><input id="edit-product-images-input" name="productImages" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple><small class="muted">حتى 3 صور. عند عدم اختيار صور جديدة ستبقى الصور الحالية.</small><div class="product-image-preview review-upload-preview"></div></div>' +
      '<div class="field full"><label>رابط الصورة الرئيسية الحالية</label><input name="imageUrl" type="url" value="' + esc(product.imageUrl || "") + '" placeholder="https://..."></div>' +
      '<div class="field full"><label>المتغيرات والمخزون</label><textarea name="variantsText" rows="6" placeholder="S | أسود | 10 | #222222 | SKU-001">' + esc(variantsText) + '</textarea><small class="muted">كل سطر: المقاس | اللون | الكمية | HEX اختياري | SKU اختياري | باركود اختياري | سعر خاص اختياري. اترك الحقل فارغاً لاستخدام المخزون العام.</small></div>' +
      '<div class="field full"><label>الوصف</label><textarea name="description" rows="4">' + esc(product.description || "") + '</textarea></div>' +
      '<div class="field full"><label>الوصف بالإنجليزية (اختياري)</label><textarea name="descriptionEn" rows="3">' + esc(product.descriptionEn || "") + '</textarea></div>' +
      '<div class="field full"><button class="btn" type="submit">حفظ تعديلات المنتج</button></div>' +
      '</form>';
    modal("تعديل المنتج", html);
  }

  function renderTeamPanel() {
    const storeId = state.user?.primaryWorkspaceId || "";
    const access = (state.user?.storeAccess || []).find(x => x.storeId === storeId);
    const platformAdmin = isDeveloper() || state.user?.systemPermissions?.includes("system.admin.full");
    const isOwner = !!access?.isOwner;
    if (!storeId || (!isOwner && !platformAdmin)) return "";
    const delegationEnabled = !!state.storeDelegationEnabled;
    const roles = [
      ["sales_manager","مدير المبيعات"],["sales_staff","موظف المبيعات"],
      ["marketing_manager","مدير التسويق"],["marketing_staff","موظف التسويق"],
      ["customer_service_manager","مدير خدمة العملاء"],["customer_service_staff","موظف خدمة العملاء"],
      ["delivery_manager","مدير التوصيل"],["delivery_staff","موظف التوصيل"],
      ["cashier","أمين صندوق"],["inventory","مسؤول المخزون"],["support","الدعم"],
    ];
    const members = (state.storeTeam || []).filter(m => m.member_role !== "owner");
    const rows = members.map(member => {
      const id = member.id || member.member_id;
      const name = member.full_name || member.name || member.email || "عضو فريق";
      const permissions = member.effective_permissions || member.permissions || [];
      return '<tr><td><strong>' + esc(name) + '</strong><small class="muted">' + esc(member.email || "") + '</small></td>' +
        '<td>' + esc(member.member_role || "") + '</td>' +
        '<td><small>' + (permissions.map(p => esc(p)).join("، ") || "صلاحيات الدور") + '</small></td>' +
        '<td><span class="status-pill ' + (member.is_active ? "ok" : "no") + '">' + (member.is_active ? "نشط" : "موقوف") + '</span></td>' +
        '<td><div class="request-actions"><button class="btn outline small" data-action="team-edit-permissions" data-member-id="' + esc(id) + '">الصلاحيات</button>' +
        '<button class="btn small ' + (member.is_active ? "danger" : "soft") + '" data-action="team-toggle" data-member-id="' + esc(id) + '" data-active="' + (member.is_active ? "false" : "true") + '">' + (member.is_active ? "إيقاف" : "تفعيل") + '</button></div></td></tr>';
    }).join("");
    const permissionChecks = (state.teamPermissions || []).map(p =>
      '<label class="inline-check"><input type="checkbox" name="permissions" value="' + esc(p.code) + '"> ' + esc(p.nameAr) + '</label>'
    ).join("");
    const roleOptions = roles.map(([value,label]) =>
      '<option value="' + value + '">' + label + '</option>'
    ).join("");
    const body = delegationEnabled
      ? '<form id="team-member-form" class="form-grid"><div class="field"><label>البريد الإلكتروني للموظف</label><input name="email" type="email" required></div>' +
        '<div class="field"><label>نوع الحساب داخل المتجر</label><select name="memberRole" required>' + roleOptions + '</select></div>' +
        '<div class="field full"><details><summary>تخصيص الصلاحيات (اختياري)</summary><div class="check-grid">' + permissionChecks + '</div>' +
        '<small class="muted">عند عدم اختيار أي صلاحية سيُستخدم نموذج صلاحيات الدور الافتراضي.</small></details></div>' +
        '<div class="field full"><button class="btn" type="submit">إضافة الموظف إلى المتجر</button></div></form>'
      : '<p class="muted">لا يمكن إضافة موظفين قبل تفعيل التفويض.</p>';
    return '<section class="panel"><div class="section-head"><div><span class="section-kicker">STORE TEAM</span><h2>فريق المتجر</h2><p>إضافة الموظفين وتحديد صلاحياتهم داخل هذا المتجر فقط.</p></div>' +
      '<button class="btn outline small" data-action="reload-team">تحديث</button></div>' +
      '<div class="notice">' + (delegationEnabled ? "التفويض مفعّل؛ يمكن إدارة الأدوار والصلاحيات القابلة للتفويض." : "التفويض غير مفعّل. فعّله قبل إضافة أعضاء الفريق.") + '</div>' +
      '<div class="form-actions"><button class="btn soft small" data-action="toggle-team-delegation" data-enabled="' + (delegationEnabled ? "false" : "true") + '">' +
      (delegationEnabled ? "إيقاف التفويض" : "تفعيل التفويض") + '</button></div>' + body +
      '<div class="data-table-wrap"><table class="data-table"><thead><tr><th>الموظف</th><th>الدور</th><th>الصلاحيات الفعلية</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5">لا يوجد موظفون تابعون لهذا المتجر.</td></tr>') + '</tbody></table></div></section>';
  }

  function renderSeller() {
    const products = state.products.filter((p) => !!state.user?.primaryWorkspaceId && p.storeId === state.user.primaryWorkspaceId);
    const canManage = state.user?.permissions?.includes("products.manage") || isDeveloper();
    const canAdjustInventory = state.user?.permissions?.includes("inventory.manage") || isDeveloper();
    const productRows = products.length
      ? `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>المنتج / المتغير</th><th>السعر</th><th>الرصيد</th><th>الخيارات</th><th>الحالة / التسوية</th></tr></thead><tbody>${products.map((p) => {
          const variants = Array.isArray(p.variants) && p.variants.length
            ? p.variants
            : [{ id: null, sizeLabel: "", colorLabel: "", stockQuantity: Number(p.stock || 0), isProductStock: true }];
          const detailRows = variants.map((v) => {
            const variantId = v.id || "";
            const inputKey = variantId || p.id;
            const qtyId = `inventory-qty-${inputKey}`;
            const noteId = `inventory-note-${inputKey}`;
            const label = v.isProductStock
              ? "المخزون العام"
              : [v.sizeLabel, v.colorLabel].filter(Boolean).join(" / ") || "متغير بدون تسمية";
            const controls = canAdjustInventory
              ? `<div class="inventory-adjust-controls">
                   <input id="${esc(qtyId)}" type="number" min="1" max="10000" step="1" value="1" aria-label="كمية التعديل">
                   <input id="${esc(noteId)}" type="text" maxlength="300" value="تسوية مخزون" aria-label="سبب التعديل">
                   <button class="btn soft small" data-action="adjust-inventory" data-product-id="${esc(p.id)}" data-variant-id="${esc(variantId)}" data-sign="1" data-qty-id="${esc(qtyId)}" data-note-id="${esc(noteId)}">زيادة</button>
                   <button class="btn small danger" data-action="adjust-inventory" data-product-id="${esc(p.id)}" data-variant-id="${esc(variantId)}" data-sign="-1" data-qty-id="${esc(qtyId)}" data-note-id="${esc(noteId)}">نقص</button>
                 </div>`
              : `<small class="muted">تتطلب صلاحية inventory.manage</small>`;
            return `<tr class="variant-stock-row"><td>↳ ${esc(label)}</td><td>—</td><td><strong>${Number(v.stockQuantity || 0)}</strong></td><td>${v.sku ? `SKU: ${esc(v.sku)}` : "—"}</td><td>${controls}</td></tr>`;
          }).join("");
          return `<tr class="seller-product-row"><td><strong>${esc(p.title)}</strong></td><td>${money(p.price)}</td><td>${Number(p.stock || 0)}</td><td>${variants.length === 1 && variants[0].isProductStock ? "مخزون عام" : Number(p.variants?.length || 0) + " متغير"}</td><td>${p.isPublished ? "منشور" : "مسودة"} ${canManage?`<button class="btn outline small" data-action="edit-store-product" data-product-id="${esc(p.id)}">تعديل</button>`:""}</td></tr>${detailRows}`;
        }).join("")}</tbody></table></div>`
      : `<div class="empty-state"><strong>لا توجد منتجات منشورة لهذا المتجر بعد</strong><p>ستظهر المنتجات هنا بعد حفظها ونشرها.</p></div>`;
    const canViewInventory = isDeveloper() || state.user?.permissions?.includes("inventory.view") || state.user?.permissions?.includes("inventory.manage");
    const discrepancyPanel = !canViewInventory ? "" : state.inventoryReportError
      ? `<section class="panel"><div class="section-head"><div><span class="section-kicker">INVENTORY RECONCILIATION</span><h2>مطابقة المخزون</h2></div><button class="text-link" data-action="reload-inventory-report">إعادة المحاولة</button></div><div class="notice">${esc(state.inventoryReportError)}</div></section>`
      : `<section class="panel"><div class="section-head"><div><span class="section-kicker">INVENTORY RECONCILIATION</span><h2>مطابقة رصيد المنتج والمتغيرات</h2><p>${state.inventoryDiscrepancies.length ? `${state.inventoryDiscrepancies.length} حالة تحتاج مراجعة` : "لا توجد فروقات مسجلة"}</p></div><button class="text-link" data-action="reload-inventory-report">تحديث التقرير</button></div>${state.inventoryDiscrepancies.length
          ? `<div class="notice">هذا التقرير للقراءة فقط. لا تتم تسوية الفروقات تلقائياً؛ راجع الكميات واعتمد التعديل من أدوات المخزون بعد التحقق الفعلي.</div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>المنتج / المتغير</th><th>رصيد الكتالوج</th><th>مجموع المتغيرات</th><th>الفرق</th></tr></thead><tbody>${state.inventoryDiscrepancies.map((item) => {
              const diff = Number(item.branch_stock || 0) - Number(item.catalog_stock || 0);
              return `<tr><td><strong>${esc(item.product_name || "منتج")}</strong><small class="muted">${esc(item.variant_label || "مخزون عام")}</small></td><td>${Number(item.catalog_stock || 0)}</td><td>${Number(item.branch_stock || 0)}</td><td><span class="status-pill ${diff > 0 ? "pending" : "no"}">${diff > 0 ? "+" : ""}${diff}</span></td></tr>`;
            }).join("")}</tbody></table></div>`
          : `<div class="notice">لا توجد فروقات بين رصيد المنتج ومجموع المتغيرات وفق البيانات الحالية.</div>`}</section>`;
    return `<div class="page-title"><span class="section-kicker">SELLER WORKSPACE</span><h1>مساحة المتجر</h1><p>${esc(state.user?.storeName || "متجرك")}</p></div>
      ${state.user?.accountStatus==="pending"?`<div class="notice">لم يتم اعتماد المتجر بعد. ستصبح عمليات إدارة المنتجات والطلبات متاحة بعد اعتماد المتجر وتفعيل عضوية المالك.</div>`:""}
      <div class="stats-grid"><div class="stat-card"><small>منتجات المتجر الظاهرة</small><strong>${products.length}</strong></div><div class="stat-card"><small>الطلبات الظاهرة</small><strong>${state.sellerOrders.length}</strong></div><div class="stat-card"><small>صلاحيات الحساب</small><strong style="font-size:14px">${esc(state.user?.memberRole||roleLabel())}</strong></div><div class="stat-card"><small>حالة الحساب</small><strong style="font-size:14px">${esc(state.user?.accountStatus||"—")}</strong></div></div>
      ${canManage?`<section class="panel"><h2>إضافة منتج جديد</h2><p>يمكنك حفظ مخزون عام أو إدخال مخزون مستقل لكل مقاس ولون. عند إدخال جدول التركيبات يصبح هو مصدر المخزون الفعلي للمنتج.</p><form id="product-form" class="form-grid"><div class="field full"><label>اسم المنتج</label><input name="title" required maxlength="150"></div><div class="field"><label>الاسم بالإنجليزية</label><input name="nameEn" maxlength="150"></div><div class="field"><label>العلامة التجارية</label><input name="brand" maxlength="120"></div><div class="field"><label>رمز SKU</label><input name="sku" maxlength="100"></div><div class="field"><label>الباركود</label><input name="barcode" maxlength="100"></div><div class="field"><label>الفئة</label><select name="genderCode"><option value="unisex">للجنسين</option><option value="male">رجالي</option><option value="female">نسائي</option></select></div><div class="field"><label>الفئة العمرية</label><select name="ageGroupCode"><option value="">غير محددة</option><option value="adult">بالغون</option><option value="teen">مراهقون</option><option value="child">أطفال</option><option value="baby">رضّع</option></select></div><div class="field"><label>الخامة</label><input name="material" maxlength="120"></div><div class="field"><label>حد تنبيه المخزون المنخفض</label><input name="lowStockThreshold" type="number" min="0" value="3"></div><div class="field full"><label>وسوم البحث (افصل بينها بفواصل)</label><input name="tags" maxlength="500" placeholder="قطن، صيفي، رسمي"></div><div class="field"><label>السعر بالريال اليمني</label><input name="price" type="number" min="1" required></div><div class="field"><label>سعر قبل الخصم (اختياري)</label><input name="oldPrice" type="number" min="0"></div><div class="field"><label>المخزون العام عند عدم استخدام التركيبات</label><input name="stock" type="number" min="0" value="1"></div><div class="field"><label>التصنيف</label><select id="product-category" name="category"><option value="clothes">ملابس وأزياء</option><option value="shoes">أحذية</option><option value="bags">حقائب وشنط</option><option value="furnishings">مفروشات وأثاث</option><option value="home">أدوات ومستلزمات منزلية</option><option value="cosmetics">جمال وعطور وعناية</option><option value="accessories">إكسسوارات</option></select></div><div class="field"><label for="product-subcategory">التصنيف الفرعي</label><select id="product-subcategory" name="categorySlug">${PRODUCT_SUBCATEGORIES.clothes.map(([slug,label],index)=>`<option value="${esc(slug)}" ${index===0?"selected":""}>${esc(label)}</option>`).join("")}</select></div><div class="field full"><label for="product-images-input">صور المنتج من الهاتف (اختياري)</label><input id="product-images-input" name="productImages" type="file" accept="image/*" multiple><small class="muted">استعرض الصور المحلية أو ألبوم الصور في هاتفك. يمكنك اختيار حتى 3 صور؛ سيتم ضغطها ومعاينتها قبل رفعها.</small><div id="product-image-preview" class="product-image-preview review-upload-preview"></div></div><div class="field full"><label>أو رابط صورة خارجي (اختياري)</label><input name="imageUrl" type="url" placeholder="https://..."></div><div class="field"><label>المقاسات الوصفية (اختياري)</label><input name="sizes" placeholder="S, M, L, XL"></div><div class="field"><label>الألوان الوصفية (اختياري)</label><input name="colors" placeholder="أسود, أبيض"></div><div class="field full"><label>المخزون التفصيلي لكل خيار</label><textarea name="variantsText" rows="6" placeholder="S | أسود | 10&#10;M | أسود | 8&#10;L | أبيض | 5&#10;- | أحمر | 12"></textarea><small class="muted">كل سطر: المقاس | اللون | الكمية | رمز اللون HEX اختياري | SKU اختياري | باركود اختياري. استخدم - عندما لا يوجد مقاس أو لون. مثال: M | أسود | 8 | #222222 | SHIRT-M-BLK</small></div><div class="field full"><label>الوصف</label><textarea name="description"></textarea></div><div class="field full"><button class="btn" type="submit">حفظ المنتج والمخزون</button></div></form></section>`:`<div class="notice">لا تتوفر لحسابك حالياً صلاحية إدارة المنتجات. يلزم من مدير المتجر منح products.manage.</div>`}
      <section class="panel"><div class="section-head"><div><span class="section-kicker">STORE PRODUCTS</span><h2>منتجات متجرك</h2></div><button class="text-link" data-action="reload-seller">تحديث</button></div>${productRows}</section>
      ${discrepancyPanel}
      ${renderTeamPanel()}
      <section class="panel"><div class="section-head"><div><span class="section-kicker">STORE ORDERS</span><h2>طلبات المتجر</h2></div><button class="text-link" data-action="reload-seller">تحديث</button></div>${renderOrders(state.sellerOrders,true)}</section>`;
  }

  function renderAdmin() {
    const data = state.admin;
    if (!data) return `<div class="empty-state"><strong>تعذر تحميل لوحة الإدارة</strong><button class="btn" data-action="reload-admin">إعادة المحاولة</button></div>`;
    const stats = data.stats || {};
    const requests = (data.requests || []).filter((r) => r.status === "pending");
    const canReviewMerchants = isDeveloper() || state.user?.role==="system_admin" || state.user?.systemPermissions?.includes("system.admin.full") || state.user?.systemPermissions?.includes("accounts.review");
    const pendingRequests = requests.filter((r) => r.requestedRole === "merchant" ? canReviewMerchants : true);
    const platformCodes = (data.catalog || []).filter((p) => p.platformGrantable);
    const admins = (data.users || []).filter((u) => ["admin","system_admin"].includes(u.role));
    const reviewRows = state.adminReviews?.reviews || [];
    const historyRows = state.adminReviews?.history || [];
    const decisionLabels = { approve:"اعتماد ونشر", reject:"رفض وحذف", hide:"إخفاء", restore:"إعادة نشر", dismiss:"إغلاق البلاغات" };
    const historyPanel = '<div class="review-history"><div class="section-head"><div><span class="section-kicker">MODERATION AUDIT</span><h3>السجل التاريخي لقرارات الإشراف</h3><p>سجل للقرارات الإدارية السابقة، مع اسم المشرف ووقت القرار.</p></div><span class="status-pill">' + historyRows.length + ' قرار</span></div>' +
      (historyRows.length ? historyRows.map((entry) => '<article class="review-history-item"><div class="review-history-heading"><strong>' + esc(decisionLabels[entry.decision] || entry.action || "قرار إشراف") + '</strong><small>' + dateLabel(entry.createdAt) + '</small></div><p><b>المنتج:</b> ' + esc(entry.productTitle || "منتج") + ' · <b>صاحب التقييم:</b> ' + esc(entry.reviewerName || "عميل") + '</p><p><b>اتخذ القرار:</b> ' + esc(entry.actorName || "مشرف") + ' · <b>النجوم:</b> ' + Number(entry.rating || 0) + ' · <b>الصور:</b> ' + Number(entry.imageCount || 0) + '</p>' + (entry.commentPreview ? '<blockquote>' + esc(entry.commentPreview) + '</blockquote>' : "") + '<small class="muted">معرّف التقييم: ' + esc(String(entry.reviewId || "").slice(0, 8)) + '</small></article>').join("") : '<div class="empty-state"><strong>لا توجد قرارات إشراف مسجلة حتى الآن</strong><p>ستظهر هنا كل قرارات الاعتماد والرفض والإخفاء وإعادة النشر وإغلاق البلاغات.</p></div>') +
      '</div>';
    const reportReasonText = { spam:"إعلان أو محتوى مزعج", offensive:"محتوى مسيء", irrelevant:"لا علاقة له بالمنتج", fake:"تقييم مزيّف", other:"سبب آخر" };
    const reviewPanel = canModerateProductReviews() ? `<section class="panel"><div class="section-head"><div><span class="section-kicker">CUSTOMER REVIEWS</span><h2>مراجعة تقييمات العملاء والبلاغات</h2><p>تُعتمد التقييمات الجديدة، وتراجع البلاغات الواردة عن التقييمات المنشورة.</p></div><button class="text-link" data-action="reload-admin">تحديث</button></div>
      <div class="stats-grid"><div class="stat-card"><small>تقييمات بانتظار الاعتماد</small><strong>${Number(state.adminReviews?.pendingCount || 0)}</strong></div><div class="stat-card"><small>تقييمات عليها بلاغات مفتوحة</small><strong>${Number(state.adminReviews?.reportedCount || 0)}</strong></div></div>
      ${state.adminReviews?.error ? `<div class="error-box">${esc(state.adminReviews.error)}</div>` : reviewRows.length ? reviewRows.map((review) => {
        const reports = Array.isArray(review.reports) ? review.reports : [];
        const isReported = reports.length > 0;
        const statusText = isReported ? (review.isPublished ? "منشور وعليه بلاغات" : "مخفي مؤقتاً بسبب البلاغات") : "بانتظار الاعتماد";
        let actions = "";
        if (!isReported) actions = `<button class="btn small" data-action="moderate-product-review" data-decision="approve" data-id="${esc(review.id)}">اعتماد ونشر</button><button class="btn small danger" data-action="moderate-product-review" data-decision="reject" data-id="${esc(review.id)}">رفض وحذف</button>`;
        else if (review.isPublished) actions = `<button class="btn small danger" data-action="moderate-product-review" data-decision="hide" data-id="${esc(review.id)}">إخفاء التقييم</button><button class="btn small soft" data-action="moderate-product-review" data-decision="dismiss" data-id="${esc(review.id)}">تجاهل البلاغات</button>`;
        else actions = `<button class="btn small" data-action="moderate-product-review" data-decision="restore" data-id="${esc(review.id)}">إعادة نشر التقييم</button><button class="btn small soft" data-action="moderate-product-review" data-decision="dismiss" data-id="${esc(review.id)}">إغلاق البلاغات</button><button class="btn small danger" data-action="moderate-product-review" data-decision="reject" data-id="${esc(review.id)}">حذف التقييم نهائياً</button>`;
        const reviewPhotos = Array.isArray(review.images) ? review.images.slice(0, 3).map((url, index) =>
          '<button class="review-photo-button" type="button" data-action="preview-review-image" data-url="' + esc(url) + '" aria-label="معاينة صورة التقييم ' + (index + 1) + '"><img src="' + esc(url) + '" alt="صورة مرفقة بالتقييم" loading="lazy"></button>'
        ).join("") : "";
        const reviewGallery = reviewPhotos ? '<div class="review-image-gallery">' + reviewPhotos + '</div>' : "";
        return `<article class="request-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><h3>${esc(review.productTitle || "منتج")}</h3><span class="status-pill pending">${statusText}</span></div>
          <div style="display:flex;align-items:center;gap:12px;margin:9px 0">${review.imageUrl ? `<img src="${esc(review.imageUrl)}" alt="${esc(review.productTitle || "المنتج")}" style="width:62px;height:72px;object-fit:cover;border-radius:9px;background:#eee">` : ""}
            <div><b>${esc(review.authorName || "عميل")}</b><p style="margin:4px 0;color:var(--gold)">${"★".repeat(Math.max(0,Math.min(5,Number(review.rating||0))))}${"☆".repeat(5-Math.max(0,Math.min(5,Number(review.rating||0))))}</p><small class="muted">${dateLabel(review.createdAt)}</small></div>
          </div>
          <p>${esc(review.comment || "بدون تعليق مكتوب")}</p>
          ${reviewGallery}
          ${isReported ? `<div class="notice" style="margin:10px 0"><strong>${reports.length} بلاغ مفتوح</strong><ul>${reports.map(report => `<li><b>${esc(reportReasonText[report.reason] || report.reason)}</b>${report.details ? " — " + esc(report.details) : ""} <small>· ${esc(report.reporterName || "عميل")} · ${dateLabel(report.createdAt)}</small></li>`).join("")}</ul></div>` : ""}
          <div class="request-actions">${actions}</div>
        </article>`;
      }).join("") : `<div class="empty-state"><strong>لا توجد تقييمات بانتظار المراجعة أو بلاغات مفتوحة</strong><p>ستظهر هنا التقييمات الجديدة والبلاغات التي يرسلها العملاء.</p></div>`}
      ${historyPanel}
    </section>` : "";
    return `<div class="page-title"><span class="section-kicker">CONTROL CENTER</span><h1>لوحة إدارة المنصة</h1><p>البيانات المعروضة مقيدة بالمنح والصلاحيات الفعلية لهذا الحساب.</p></div>
      <div class="stats-grid"><div class="stat-card"><small>المستخدمون</small><strong>${Number(stats.users||0)}</strong></div><div class="stat-card"><small>التجار</small><strong>${Number(stats.merchants||0)}</strong></div><div class="stat-card"><small>العملاء</small><strong>${Number(stats.customers||0)}</strong></div><div class="stat-card"><small>طلبات بانتظار الاعتماد</small><strong>${Number(stats.pendingMerchants||0)}</strong></div></div>
      <section class="panel"><div class="section-head"><div><span class="section-kicker">APPROVAL QUEUE</span><h2>طلبات الحسابات والمتاجر</h2></div><button class="text-link" data-action="reload-admin">تحديث</button></div>${pendingRequests.length?pendingRequests.map((r)=>`<article class="request-card"><h3>${esc(r.fullName||"طلب حساب جديد")} · ${esc(r.requestedRole==="merchant"?"فتح متجر":"طلب انضمام فريق")}</h3><p>${esc(r.phone||"")} · ${esc(r.note||"")}</p><p>تاريخ الطلب: ${dateLabel(r.createdAt)} · ${esc(r.workspaceId||"")}</p><div class="request-actions"><button class="btn small" data-action="review-request" data-id="${esc(r.id)}" data-approve="true">اعتماد</button><button class="btn small danger" data-action="review-request" data-id="${esc(r.id)}" data-approve="false">رفض</button></div></article>`).join(""):`<div class="empty-state"><strong>لا توجد طلبات معلقة</strong><p>ستظهر الطلبات الجديدة هنا عند تقديمها.</p></div>`}</section>
      ${reviewPanel}<section class="panel"><div class="section-head"><div><span class="section-kicker">MERCHANT STORES</span><h2>المتاجر</h2></div></div><div class="data-table-wrap"><table class="data-table"><thead><tr><th>المتجر</th><th>المدينة</th><th>الحالة</th><th>المنتجات</th><th>الطلبات</th><th>التجربة</th></tr></thead><tbody>${(data.workspaces||[]).map(w=>`<tr><td>${esc(w.name)}</td><td>${esc(w.city||"—")}</td><td><span class="status-pill ${w.status==="active"?"ok":"pending"}">${esc(w.status)}</span></td><td>${Number(w.productsCount||0)}</td><td>${Number(w.ordersCount||0)}</td><td>${w.trialDaysLeft===null?"—":`${Number(w.trialDaysLeft)} يوم`}</td></tr>`).join("")||`<tr><td colspan="6">لا توجد متاجر ضمن صلاحيات العرض.</td></tr>`}</tbody></table></div></section>
      ${data.commissionTotals?.available ? `<section class="panel"><div class="section-head"><div><span class="section-kicker">PLATFORM COMMISSIONS</span><h2>تحصيل عمولات المنصة</h2><p>لا يظهر في الرصيد القابل للتحصيل إلا ما يخص الطلبات المسلّمة والمدفوعة، بعد خصم التحصيلات السابقة.</p></div><button class="btn small" type="button" data-action="record-commission">تسجيل تحصيل</button></div>
        <div class="stats-grid"><div class="stat-card"><small>الرصيد القابل للتحصيل</small><strong>${money(data.commissionTotals?.due||0)}</strong></div><div class="stat-card"><small>إجمالي المبيعات</small><strong>${money(data.commissionTotals?.gross||0)}</strong></div><div class="stat-card"><small>إجمالي العمولات</small><strong>${money(data.commissionTotals?.commissionTotal||0)}</strong></div><div class="stat-card"><small>إجمالي المحصّل</small><strong>${money(data.commissionTotals?.collected||0)}</strong></div></div>
        <div class="data-table-wrap"><table class="data-table"><thead><tr><th>المتجر</th><th>الطلبات المسجلة</th><th>المبيعات</th><th>العمولة</th><th>المحصّل</th><th>المتبقي</th><th>التذكير</th><th>الإجراء</th></tr></thead><tbody>${(data.commissionReports||[]).map(r=>`<tr><td>${esc(r.storeName)}<small class="muted">${esc(r.ownerName)}</small></td><td>${Number(r.ordersCount||0)}</td><td>${money(r.grossSales)}</td><td>${money(r.commissionTotal)}</td><td>${money(r.collectedCommission)}</td><td><strong>${money(r.pendingCommission)}</strong></td><td>${(data.commissionReminders||[]).some(x=>x.storeId===r.storeId) ? `<a class="text-link" href="${esc((data.commissionReminders||[]).find(x=>x.storeId===r.storeId)?.whatsappUrl||"#")}" target="_blank" rel="noopener noreferrer">فتح تذكير واتساب</a>` : "—"}</td><td>${r.pendingCommission>0 ? `<button class="btn small" type="button" data-action="record-commission" data-store-id="${esc(r.storeId)}" data-store-name="${esc(r.storeName)}" data-balance="${Number(r.pendingCommission)}">تحصيل</button>` : "—"}</td></tr>`).join("") || `<tr><td colspan="8">لا توجد متاجر أو أرصدة قابلة للتحصيل حالياً.</td></tr>`}</tbody></table></div>
        <h3>سجل إيصالات التحصيل</h3><div class="data-table-wrap"><table class="data-table"><thead><tr><th>التاريخ</th><th>المتجر</th><th>المبلغ</th><th>المرجع</th><th>توزيعات الطلبات</th></tr></thead><tbody>${(data.commissionHistory||[]).map(c=>`<tr><td>${dateLabel(c.receivedAt)}</td><td>${esc((data.commissionReports||[]).find(r=>r.storeId===c.storeId)?.storeName||c.storeId)}</td><td>${money(c.amount)} ${esc(c.currencyCode)}</td><td>${esc(c.referenceNo||"—")}</td><td>${(c.allocations||[]).length} طلب · ${money((c.allocations||[]).reduce((sum,a)=>sum+Number(a.amount||0),0))}</td></tr>`).join("") || `<tr><td colspan="5">لم تُسجّل تحصيلات بعد.</td></tr>`}</tbody></table></div>
        <p class="muted">${esc(data.commissionTotals?.note||"")}</p></section>` : `<section class="panel"><h2>عمولات المنصة</h2><p>لا تتوفر صلاحية تقرير العمولات لهذا الحساب أو تعذر تحميل التقرير.</p></section>`}
      ${isDeveloper()?`<section class="panel"><h2>منح صلاحيات مديري المنصة</h2><p>هذه الإدارة متاحة لحساب المطوّر المسجّل فقط. لا يمنح دور مدير النظام صلاحيات إضافية تلقائياً.</p><form id="platform-grant-form" class="form-grid"><div class="field"><label>حساب المدير</label><select name="userId" required>${admins.map(u=>`<option value="${esc(u.id)}">${esc(u.name||u.email||u.id)}</option>`).join("")}</select></div><div class="field"><label>الصلاحية</label><select name="permissionCode" required>${platformCodes.map(p=>`<option value="${esc(p.code)}">${esc(p.titleAr||p.code)}</option>`).join("")}</select></div><div class="field"><label>الإجراء</label><select name="allowed"><option value="true">منح</option><option value="false">سحب</option></select></div><div class="field" style="justify-content:end"><button class="btn" type="submit">حفظ المنحة</button></div></form><div class="data-table-wrap"><table class="data-table"><thead><tr><th>المستخدم</th><th>الصلاحية</th><th>الحالة</th></tr></thead><tbody>${(data.platformGrants||[]).map(g=>`<tr><td>${esc((data.users||[]).find(u=>u.id===g.userId)?.name||g.userId)}</td><td>${esc(g.permissionCode)}</td><td>${g.allowed?"ممنوحة":"مسحوبة"}</td></tr>`).join("")||`<tr><td colspan="3">لا توجد منح مسجلة.</td></tr>`}</tbody></table></div></section>`:""}`;
  }

  function renderNotifications() {
    if (!state.notifications.length) return `<div class="page-title"><span class="section-kicker">NOTIFICATIONS</span><h1>الإشعارات</h1></div><div class="empty-state"><strong>لا توجد إشعارات جديدة</strong><p>ستظهر هنا تحديثات الطلبات والمتاجر والحساب.</p></div>`;
    return `<div class="page-title"><span class="section-kicker">NOTIFICATIONS</span><h1>الإشعارات</h1><button class="btn soft small" data-action="mark-all-read">تحديد الكل كمقروء</button></div>${state.notifications.map(n=>`<article class="notification-card"><div style="display:flex;justify-content:space-between;gap:10px"><strong>${esc(n.titleAr||"إشعار")}</strong><span class="status-pill ${n.isRead?"":"pending"}">${n.isRead?"مقروء":"جديد"}</span></div><p>${esc(n.bodyAr||"")}</p><p>${dateLabel(n.createdAt)}</p>${!n.isRead?`<button class="text-link" data-action="mark-notification" data-id="${esc(n.id)}">تحديد كمقروء</button>`:""}</article>`).join("")}`;
  }

  function render() {
    let html = "";
    if (state.route === "home") html = renderHome();
    else if (state.route === "stores") html = `<div class="page-title"><span class="section-kicker">STORE DIRECTORY</span><h1>تصفّح المتاجر</h1><p>متاجر نشطة ومنتجات معروضة في سوق ستايل.</p></div>${renderStores(state.stores)}<div class="section-head"><div><span class="section-kicker">LATEST PRODUCTS</span><h2>منتجات من المتاجر</h2></div></div>${renderProductGrid(filteredProducts())}`;
    else if (state.route === "offers") html = `<div class="page-title"><span class="section-kicker">SPECIAL OFFERS</span><h1>العروض والخصومات</h1><p>منتجات يظهر لها سعر سابق وسعر حالي.</p></div>${renderProductGrid(filteredProducts(),"لا توجد عروض نشطة حالياً.")}`;
    else if (state.route === "favorites") html = `<div class="page-title"><span class="section-kicker">SAVED ITEMS</span><h1>المنتجات المفضلة</h1></div>${renderProductGrid(filteredProducts(),"لم تحفظ أي منتج في المفضلة بعد.")}`;
    else if (state.route === "cart") html = renderCart();
    else if (state.route === "account") html = renderAccount();
    else if (state.route === "orders") html = `<div class="page-title"><span class="section-kicker">ORDER HISTORY</span><h1>طلباتي</h1><p>تابع حالة مشترياتك من المتاجر.</p></div>${renderOrders(state.orders,false)}${renderReturns()}`;
    else if (state.route === "shipments") html = `<div class="page-title"><span class="section-kicker">DELIVERY WORKSPACE</span><h1>إدارة الشحنات</h1><p>الشحنات المسندة إليك فقط، أو الشحنات التي يسمح دورك بإدارتها.</p></div>${renderShipments()}`;
    else if (state.route === "seller") html = renderSeller();
    else if (state.route === "admin") html = renderAdmin();
    else if (state.route === "notifications") html = renderNotifications();
    else html = renderHome();
    main.innerHTML = html;
    applyTranslations(main);
    applyTranslations(document.querySelector(".main-nav"));
    document.querySelectorAll(".nav-item[data-route]").forEach((item) => item.classList.toggle("active", item.dataset.route === state.route));
    document.getElementById("cart-count").textContent = String(currentCart().reduce((sum,item)=>sum+Number(item.quantity||0),0));
  }

  function renderError(message) {
    main.innerHTML = `<div class="empty-state"><div style="font-size:30px">!</div><strong>تعذر تحميل هذه الصفحة</strong><p>${esc(message || "حدث خطأ غير متوقع")}</p><button class="btn" data-action="retry">إعادة المحاولة</button></div>`;
  }

  function modal(title, body) {
    modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><section class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><button type="button" class="modal-close" data-action="close-modal" aria-label="إغلاق">×</button><h2>${esc(title)}</h2>${body}</section></div>`;
    applyTranslations(modalRoot);
  }

  function showLogin() {
    modal("تسجيل الدخول", `<form id="login-form" class="form-grid">
      <div class="auth-feedback" data-form-feedback role="alert" hidden></div>
      <div class="field full"><label for="login-email">البريد الإلكتروني</label><input id="login-email" name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" required></div>
      <div class="field full"><label for="login-password">كلمة المرور</label><div class="password-field"><input id="login-password" name="password" type="password" autocomplete="current-password" required><button type="button" class="password-toggle" data-action="toggle-password" data-target="login-password">إظهار</button></div></div>
      <div class="field full"><button class="btn auth-submit" type="submit">دخول</button></div>
    </form><p class="muted auth-switch">ليس لديك حساب؟ <button type="button" class="text-link" data-action="signup">أنشئ حساباً جديداً</button></p>`);
  }

  function showSignup() {
    modal("إنشاء حساب جديد", `<form id="signup-form" class="form-grid">
      <div class="auth-feedback" data-form-feedback role="alert" hidden></div>
      <div class="field full"><label for="signup-name">الاسم الكامل</label><input id="signup-name" name="name" required minlength="2" maxlength="120" autocomplete="name"></div>
      <div class="field full"><label for="signup-email">البريد الإلكتروني</label><input id="signup-email" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" required></div>
      <div class="field full"><label for="signup-phone">رقم الهاتف مع مفتاح الدولة</label><input id="signup-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+967 7XXXXXXXX" minlength="8" maxlength="24" required><small class="muted">اكتب الرقم مع مفتاح الدولة؛ يدعم أرقام اليمن ودول الخليج.</small></div>
      <div class="field full"><label for="signup-password">كلمة المرور (10 أحرف على الأقل)</label><div class="password-field"><input id="signup-password" name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required><button type="button" class="password-toggle" data-action="toggle-password" data-target="signup-password">إظهار</button></div></div>
      <div class="field full"><label for="signup-confirm-password">تأكيد كلمة المرور</label><div class="password-field"><input id="signup-confirm-password" name="confirmPassword" type="password" minlength="10" maxlength="128" autocomplete="new-password" required><button type="button" class="password-toggle" data-action="toggle-password" data-target="signup-confirm-password">إظهار</button></div></div>
      <div class="field full"><button class="btn auth-submit" type="submit">إنشاء الحساب</button></div>
    </form><p class="muted auth-switch">لديك حساب بالفعل؟ <button type="button" class="text-link" data-action="login">تسجيل الدخول</button></p><p class="auth-note">بعد إنشاء الحساب يمكنك متابعة مشترياتك وإدارة بياناتك من صفحة «حسابي».</p>`);
  }

  async function reviewBlobToDataUrl(blob) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("تعذرت قراءة الصورة المختارة."));
      reader.readAsDataURL(blob);
    });
  }

  async function compressReviewPhoto(file) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("تعذر فتح إحدى الصور. اختر صورة سليمة بصيغة JPG أو PNG أو WebP."));
        element.src = objectUrl;
      });
      const attempts = [
        { maxSide: 1600, quality: 0.82 },
        { maxSide: 1400, quality: 0.76 },
        { maxSide: 1200, quality: 0.70 },
        { maxSide: 1000, quality: 0.64 },
      ];
      for (const attempt of attempts) {
        const scale = Math.min(1, attempt.maxSide / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("ميزة معالجة الصور غير متاحة على هذا الجهاز.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", attempt.quality));
        if (blob && blob.size <= 1_258_291) return await reviewBlobToDataUrl(blob);
      }
      throw new Error("تعذر ضغط الصورة إلى الحجم المسموح. اختر صورة أصغر أو أقل دقة.");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  function renderReviewImagePreviews(input) {
    const container = input?.closest("form")?.querySelector("#review-image-preview");
    if (!container) return;
    const images = Array.isArray(input._souqPreparedImages) ? input._souqPreparedImages : [];
    container.innerHTML = images.map((url, index) =>
      '<div class="review-upload-thumb"><img src="' + esc(url) + '" alt="صورة التقييم ' + (index + 1) + '"><button type="button" class="review-remove-image" data-action="remove-review-image" data-index="' + index + '" aria-label="حذف الصورة">×</button></div>'
    ).join("");
  }

  function renderProductImagePreviews(input) {
    const container = input?.closest("form")?.querySelector(".product-image-preview, #product-image-preview");
    if (!container) return;
    const images = Array.isArray(input._souqPreparedImages) ? input._souqPreparedImages : [];
    container.innerHTML = images.map((url, index) =>
      '<div class="review-upload-thumb"><img src="' + esc(url) + '" alt="صورة المنتج ' + (index + 1) + '"><button type="button" class="review-remove-image" data-action="remove-product-image" data-index="' + index + '" aria-label="إزالة الصورة">×</button></div>'
    ).join("");
  }

  function renderReviewSection(product) {
    const items = state.productReviews.length
      ? state.productReviews.slice(0,5).map(review => {
          const photos = Array.isArray(review.images) ? review.images.slice(0,3).map((url,index) =>
            '<button class="review-photo-button" type="button" data-action="preview-review-image" data-url="' + esc(url) + '" aria-label="معاينة صورة التقييم ' + (index+1) + '"><img src="' + esc(url) + '" alt="صورة مرفقة بالتقييم" loading="lazy"></button>'
          ).join("") : "";
          const gallery = photos ? '<div class="review-image-gallery">' + photos + '</div>' : "";
          return '<article class="review-item"><strong>' + esc(review.userName || "عميل") + '</strong> <span class="review-stars">' +
            "★".repeat(Number(review.rating || 0)) + '</span><p>' + esc(review.comment || "") + '</p>' + gallery + '</article>';
        }).join("")
      : "<p>لا توجد تقييمات منشورة لهذا المنتج بعد.</p>";
    const eligibleOrders = (state.orders || []).filter(order =>
      order.status === "delivered" && (order.items || []).some(item => item.productId === product.id)
    );
    let form = "";
    if (!state.user) {
      form = '<div class="review-submit"><p>سجّل الدخول لتقييم المنتج بعد استلامه.</p><button class="btn soft small" type="button" data-action="review-login">تسجيل الدخول</button></div>';
    } else if (eligibleOrders.length) {
      const orderOptions = eligibleOrders.map(order =>
        '<option value="' + esc(order.id) + '">' + esc(order.orderNumber || order.id) + ' · ' + dateLabel(order.createdAt) + '</option>'
      ).join("");
      form = '<div class="review-submit"><h4>شارك تجربتك</h4><p class="muted">لا يمكن تقييم المنتج إلا بعد استلام طلب يحتوي عليه. سيظهر التقييم بعد فحصه.</p>' +
        '<form id="product-review-form" class="form-grid"><input type="hidden" name="productId" value="' + esc(product.id) + '">' +
        '<div class="field full"><label>الطلب الذي استلمت فيه المنتج</label><select name="orderId" required>' + orderOptions + '</select></div>' +
        '<div class="field full"><label>تقييمك</label><select name="rating" required><option value="5">★★★★★ — ممتاز جداً</option><option value="4">★★★★☆ — جيد جداً</option><option value="3">★★★☆☆ — جيد</option><option value="2">★★☆☆☆ — مقبول</option><option value="1">★☆☆☆☆ — يحتاج إلى تحسين</option></select></div>' +
        '<div class="field full"><label>تعليقك</label><textarea name="comment" required maxlength="2000" placeholder="شارك تجربتك مع المنتج..."></textarea></div>' +
        '<div class="field full"><button class="btn" type="submit">إرسال التقييم</button></div></form></div>';
    } else {
      form = '<div class="review-submit"><p class="muted">يمكنك إضافة تقييم بعد استلام هذا المنتج ضمن أحد طلباتك.</p></div>';
    }
    return '<section class="panel" style="margin-top:18px"><h3>تقييمات العملاء</h3>' + items + form + '</section>';
  }

  async function showProduct(id) {
    try {
      const data = await api(`/api/products?id=${encodeURIComponent(id)}`);
      if (state.user) await refreshOrders(false);
      state.product = data.product;
      state.productReviews = data.reviews || [];
      const p = state.product;
      state.selectedSize = "";
      state.selectedColor = "";
      state.selectedVariantId = "";
      const sizes = String(p.sizes || "").split(/[,،]/).map(s=>s.trim()).filter(Boolean);
      const colors = String(p.colors || "").split(/[,،]/).map(s=>s.trim()).filter(Boolean);
      const offer = Number(p.oldPrice||0)>Number(p.price||0);
      const productImages = (Array.isArray(p.images) ? p.images : [p.imageUrl]).filter(Boolean).slice(0, 5);
      const productImageThumbs = productImages.length > 1
        ? `<div class="product-gallery-thumbs">${productImages.map((url,index)=>`<button class="product-gallery-thumb" type="button" data-action="preview-product-image" data-url="${esc(url)}" aria-label="معاينة الصورة ${index+1}"><img src="${esc(url)}" alt="صورة المنتج ${index+1}" loading="lazy"></button>`).join("")}</div>`
        : "";
      modal(p.title, `<div class="product-modal-grid"><div>${p.imageUrl?`<img src="${esc(p.imageUrl)}" alt="${esc(p.title)}">`:`<div class="product-image-fallback" style="height:270px">◇</div>`}${productImageThumbs}</div><div><div class="product-meta"><span>${esc(p.storeName||"")}</span><span>${Number(p.rating||0)>0 ? `★ ${Number(p.rating).toFixed(1)}` : "جديد"} (${Number(p.reviewCount||0)})</span></div><h3>${esc(p.title)}</h3><p class="muted" style="font-size:12px;line-height:1.8">${esc(p.description||"لا يوجد وصف إضافي لهذا المنتج.")}</p><div class="price-row"><span class="price">${money(p.price)}</span>${offer?`<span class="old-price">${money(p.oldPrice)}</span>`:""}</div><p class="stock-note">${Number(p.stock||0)>0?`المخزون المتاح: ${Number(p.stock)}`:"قد لا يكون المنتج متاحاً حالياً"}</p>
      ${Array.isArray(p.variants)&&p.variants.length?`<b style="font-size:11px">اختر المقاس واللون المتاح</b><div class="choice-row">${p.variants.map(v=>{const label=[v.colorLabel,v.sizeLabel].filter(Boolean).join(" / ")||"خيار متاح";const stock=Number(v.stockQuantity||0);return `<button class="choice" data-action="select-variant" data-variant-id="${esc(v.id)}" data-size="${esc(v.sizeLabel||"")}" data-color="${esc(v.colorLabel||"")}" ${stock<=0?"disabled":""}>${esc(label)} · ${stock}</button>`;}).join("")}</div>`:`${sizes.length?`<b style="font-size:11px">المقاس</b><div class="choice-row">${sizes.map(s=>`<button class="choice" data-action="select-size" data-value="${esc(s)}">${esc(s)}</button>`).join("")}</div>`:""}
      ${colors.length?`<b style="font-size:11px">اللون</b><div class="choice-row">${colors.map(c=>`<button class="choice" data-action="select-color" data-value="${esc(c)}">${esc(c)}</button>`).join("")}</div>`:""}`}
      <button class="btn" style="width:100%" data-action="detail-add" data-id="${esc(p.id)}">أضف إلى السلة</button></div></div>
      ${renderReviewSection(p)}`);
    } catch (error) { toast(error.message, true); }
  }

  async function addToCart(productId, size = "", color = "", variantId = "") {
    const product = state.product?.id === productId ? state.product : state.products.find(p=>p.id===productId);
    if (!product) { toast("تعذر العثور على المنتج. حدّث الصفحة.", true); return; }
    if (state.user) {
      await api("/api/cart", { method: "POST", body: { productId, variantId: variantId || undefined, quantity: 1, size, color } });
      await refreshCart();
    } else {
      const existing = state.guestCart.find(item=>item.productId===productId && item.size===size && item.color===color);
      if (existing) existing.quantity += 1;
      else state.guestCart.push({ guestId: `guest-${Date.now()}-${Math.random().toString(16).slice(2)}`, productId, variantId, product, quantity: 1, size, color });
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(state.guestCart));
      syncHeader();
    }
    modalRoot.innerHTML = "";
    toast("تمت إضافة المنتج إلى السلة.");
  }

  async function toggleFavorite(productId) {
    if (!state.user) { showLogin(); return; }
    try {
      const result = await api("/api/favorites", { method: "POST", body: { productId } });
      state.favoriteIds = result.favoriteIds || [];
      if (state.route === "favorites") render();
      else render();
      toast(state.favoriteIds.includes(productId) ? "أضيف إلى المفضلة." : "أزيل من المفضلة.");
    } catch (error) { toast(error.message, true); }
  }

  async function changeCartQuantity(id, delta) {
    const localItem = state.guestCart.find(x=>x.guestId===id);
    if (localItem) {
      const nextQuantity = Number(localItem.quantity || 1) + delta;
      if (nextQuantity > 99) { toast("الحد الأعلى 99 قطعة للعنصر الواحد.", true); return; }
      localItem.quantity = nextQuantity;
      state.guestCart = state.guestCart.filter(x=>x.quantity>0);
      if (state.guestCart.length) localStorage.setItem(GUEST_CART_KEY, JSON.stringify(state.guestCart));
      else localStorage.removeItem(GUEST_CART_KEY);
    } else if (state.user) {
      const item = state.cart.find(x=>x.id===id);
      if (!item) return;
      const quantity = Number(item.quantity||1) + delta;
      if (quantity > 99) { toast("الحد الأعلى 99 قطعة للعنصر الواحد.", true); return; }
      await api("/api/cart", { method: "PATCH", body: { id, quantity } });
      await refreshCart();
    } else {
      return;
    }
    render();
  }

  async function removeCartItem(id) {
    const isLocalPending = state.guestCart.some(x=>x.guestId===id);
    if (isLocalPending || !state.user) {
      state.guestCart = state.guestCart.filter(x=>x.guestId!==id);
      if (state.guestCart.length) localStorage.setItem(GUEST_CART_KEY, JSON.stringify(state.guestCart));
      else localStorage.removeItem(GUEST_CART_KEY);
    } else {
      await api("/api/cart", { method: "DELETE", body: { id } });
      await refreshCart();
    }
    render();
  }

  async function showCheckout() {
    if (!state.user) return showLogin();
    try {
      state.checkoutOptions = await api("/api/checkout-options");
    } catch (error) {
      toast(error.message || "تعذر تحميل وسائل الدفع والتوصيل.",true);
      return;
    }
    const defaultAddress = state.addresses.find((address) => address.isDefault) || state.addresses[0] || null;
    const savedAddressSelect = state.addresses.length ? `<div class="field full"><label for="checkout-saved-address">استخدم عنواناً محفوظاً</label><select id="checkout-saved-address"><option value="">إدخال عنوان جديد</option>${state.addresses.map((address) => `<option value="${esc(address.id)}" ${address.id === defaultAddress?.id ? "selected" : ""}>${esc(address.recipientName)} · ${esc(address.city)}${address.isDefault ? " · افتراضي" : ""}</option>`).join("")}</select></div>` : `<div class="notice">يمكنك حفظ عناوينك من صفحة «حسابي» لاستخدامها في الطلبات القادمة.</div>`;
    const name = defaultAddress?.recipientName || state.user.name || "";
    const phone = defaultAddress?.phone || state.user.phone || "";
    const city = defaultAddress?.city || "";
    const district = defaultAddress?.district || "";
    const addressLine = defaultAddress?.addressLine || "";
    const landmark = defaultAddress?.landmark || "";
    const paymentMethods=state.checkoutOptions?.paymentMethods || [];
    const shippingMethods=state.checkoutOptions?.shippingMethods || [];
    const defaultPayment=paymentMethods.find(x=>x.code==="cash_on_delivery")?.code || paymentMethods[0]?.code || "";
    const defaultShipping=shippingMethods.find(x=>x.code==="standard")?.code || shippingMethods[0]?.code || "";
    const paymentSelect=`<div class="field"><label>طريقة الدفع</label><select name="paymentMethod" required>${paymentMethods.map(p=>`<option value="${esc(p.code)}" ${p.code===defaultPayment?"selected":""}>${esc(p.nameAr)}${p.requiresProof?" · يتطلب إثباتاً":""}</option>`).join("")}</select><small class="muted">تختلف خيارات الدفع حسب الوسائل المفعلة في المنصة.</small></div>`;
    const shippingSelect=`<div class="field"><label>طريقة التوصيل</label><select name="shippingMethod" required>${shippingMethods.map(s=>`<option value="${esc(s.code)}" ${s.code===defaultShipping?"selected":""}>${esc(s.nameAr)} · ${Number(s.etaDays||0)} يوم</option>`).join("")}</select></div>`;
    if (!paymentMethods.length || !shippingMethods.length) return toast("لا توجد حالياً وسائل دفع أو توصيل مفعّلة. يرجى التواصل مع الإدارة.",true);
    modal("إتمام الطلب", `<div class="notice">سيتم إنشاء طلب منفصل لكل متجر في سلتك. تُحسب رسوم التوصيل حسب قواعد المتجر والمنطقة، ويُطبّق التوصيل المجاني عند استيفاء شروط المتجر والحد المعتمد.</div>${state.addresses.length && !state.addresses.some((address) => address.isDefault) ? '<div class="notice">لا يوجد عنوان افتراضي بعد؛ تم تعبئة أحدث عنوان محفوظ ويمكنك اختيار عنوان آخر.</div>' : ""}<form id="checkout-form" class="form-grid">${savedAddressSelect}<div class="field"><label>اسم المستلم</label><input id="checkout-name" name="customerName" value="${esc(name)}" required></div><div class="field"><label>رقم الهاتف</label><input id="checkout-phone" name="phone" type="tel" value="${esc(phone)}" required></div><div class="field"><label>المدينة</label><input id="checkout-city" name="city" value="${esc(city)}" required placeholder="مثال: صنعاء"></div><div class="field"><label>الحي / المنطقة</label><input id="checkout-district" name="district" value="${esc(district)}" placeholder="المنطقة"></div><div class="field full"><label>العنوان بالتفصيل</label><input id="checkout-address" name="address" value="${esc(addressLine)}" required placeholder="الشارع، الحي، رقم المنزل"></div><div class="field full"><label>علامة مميزة (اختياري)</label><input id="checkout-landmark" name="landmark" value="${esc(landmark)}"></div><div class="field full"><label>ملاحظات للمتجر (اختياري)</label><textarea name="customerNote"></textarea></div>${paymentSelect}${shippingSelect}<div class="field full"><button class="btn" type="submit">تأكيد وإرسال الطلب</button></div></form>`);
  }

  function showPaymentProof(order) {
    modal("إثبات تحويل الطلب", `<div class="notice">الطلب ${esc(order.orderNumber||order.id)} · المبلغ ${money(order.total)} ${esc(order.currency||"YER")}</div><form id="payment-proof-form" class="form-grid"><input type="hidden" name="orderId" value="${esc(order.id)}"><div class="field full"><label>رقم التحويل أو المرجع (اختياري)</label><input name="referenceNo" maxlength="120"></div><div class="field full"><label>صورة أو ملف الإيصال</label><input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><small class="muted">JPG أو PNG أو WebP أو PDF، بحد أقصى 5 ميجابايت. أرسل الملف أو رقم المرجع.</small></div><div class="field full"><button class="btn" type="submit">إرسال الإثبات للمراجعة</button></div></form>`);
  }

  function showReturnForm(orderId,itemId) {
    const reasons=state.returnReasons || [];
    if (!reasons.length) return toast("تعذر تحميل أسباب الإرجاع المعتمدة.",true);
    modal("طلب إرجاع منتج", `<p class="muted">يمكن تقديم طلب الإرجاع بعد تسليم الطلب. ستراجع المتجر الطلب وفق سياسة الإرجاع.</p><form id="return-form" class="form-grid"><input type="hidden" name="orderId" value="${esc(orderId)}"><input type="hidden" name="orderItemId" value="${esc(itemId)}"><div class="field full"><label>سبب الإرجاع</label><select name="reasonCode" required>${reasons.map(r=>`<option value="${esc(r.code)}">${esc(r.nameAr)}</option>`).join("")}</select></div><div class="field full"><label>تفاصيل إضافية</label><textarea name="details" maxlength="1000" placeholder="اكتب تفاصيل المشكلة أو سبب الإرجاع..."></textarea></div><div class="field full"><button class="btn" type="submit">إرسال طلب الإرجاع</button></div></form>`);
  }

  function showCreateStoreForm() {
    modal("إنشاء متجرك", `<p class="muted">يجب أن يكون حساب التاجر معتمداً ونشطاً. ستُنشأ عضوية مالك المتجر والفرع الرئيسي تلقائياً، وتبدأ التجربة وفق إعدادات المنصة.</p><form id="store-create-form" class="form-grid"><div class="field full"><label>اسم المتجر</label><input name="name" required minlength="2" maxlength="120"></div><div class="field"><label>رقم هاتف المتجر</label><input name="phone" type="tel" value="${esc(state.user?.phone||"")}" maxlength="24"></div><div class="field"><label>المدينة</label><input name="city" required maxlength="80"></div><div class="field full"><label>العنوان</label><input name="address" maxlength="300"></div><div class="field"><label>العملة الأساسية</label><select name="currencyCode"><option value="YER">ريال يمني</option><option value="SAR">ريال سعودي</option><option value="AED">درهم إماراتي</option></select></div><div class="field"><label>نوع المتجر</label><select name="sellerTypeCode"><option value="individual">فردي</option><option value="small">متجر صغير</option><option value="medium">متجر متوسط</option><option value="large">متجر كبير</option></select></div><div class="field full"><label>وصف المتجر (اختياري)</label><textarea name="description" maxlength="1000"></textarea></div><div class="field full"><button class="btn" type="submit">إنشاء المتجر</button></div></form>`);
  }

  function showTeamPermissions(member) {
    const available=state.teamPermissions || [];
    const selected=new Set(member.effective_permissions || []);
    modal("صلاحيات عضو الفريق", `<p class="muted">يمكن منح الصلاحيات القابلة للتفويض فقط. لا يستطيع الموظف منح صلاحيات إدارة الفريق أو صلاحيات المنصة.</p><form id="team-permissions-form" class="form-grid"><input type="hidden" name="memberId" value="${esc(member.member_id)}"><div class="field full"><div class="check-grid">${available.map(p=>`<label class="inline-check"><input type="checkbox" name="permissions" value="${esc(p.code)}" ${selected.has(p.code)?"checked":""}> ${esc(p.nameAr)}</label>`).join("")}</div></div><div class="field full"><button class="btn" type="submit">حفظ الصلاحيات</button></div></form>`);
  }

  function showRequestStore() {
    modal("طلب فتح متجر", `<p class="muted">أدخل اسم المتجر والمدينة. سيصل الطلب إلى الإدارة للمراجعة، وتبدأ فترة التجربة المجانية بعد الاعتماد.</p><form id="request-store-form" class="form-grid"><div class="field full"><label>اسم المتجر المقترح</label><input name="storeName" required maxlength="120"></div><div class="field full"><label>المدينة</label><input name="city" required></div><div class="field full"><button class="btn" type="submit">إرسال طلب فتح المتجر</button></div></form>`);
  }

  function renderStatusError(error) {
    if (error.status === 401) { clearAuth(); showLogin(); return; }
    toast(error.message || "حدث خطأ", true);
  }

  document.addEventListener("click", async (event) => {
    const origin = event.target instanceof Element ? event.target : null;
    if (!origin) return;
    const backdrop = origin.closest("[data-modal-backdrop]");
    if (backdrop && origin === backdrop) { modalRoot.innerHTML = ""; return; }
    const target = origin.closest("[data-action], [data-route]");
    if (!target) return;
    const route = target.dataset.route;
    if (route) {
      event.preventDefault();
      if (route === "account" && !state.user) { showLogin(); return; }
      if (route !== "home") state.storeSlug = "";
      await openRoute(route);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const action = target.dataset.action;
    try {
      if (action === "close-modal") modalRoot.innerHTML = "";
      else if (action === "resend-confirmation") {
        const email = String(state.pendingVerificationEmail || "").trim();
        if (!email) throw new Error("أعد محاولة التسجيل لتحديد البريد المطلوب تأكيده.");
        const originalText = target.textContent || "إعادة إرسال رسالة التأكيد";
        target.setAttribute("disabled", "disabled");
        target.textContent = "جارٍ إرسال الطلب...";
        try {
          const result = await api("/api/auth", { method: "POST", body: { action: "resend", email } });
          target.textContent = "تم طلب إعادة الإرسال";
          toast(result.message || "إذا كان البريد غير مؤكد، فستصل رسالة جديدة.");
        } catch (error) {
          target.textContent = originalText;
          throw error;
        } finally {
          target.removeAttribute("disabled");
        }
      }
      else if (action === "toggle-password") {
        const input = document.getElementById(target.dataset.target || "");
        if (input instanceof HTMLInputElement) {
          input.type = input.type === "password" ? "text" : "password";
          target.textContent = input.type === "password" ? "إظهار" : "إخفاء";
        }
      }
      else if (action === "login") showLogin();
      else if (action === "signup") showSignup();
      else if (action === "preview-review-image") {
        const url = target.dataset.url || "";
        if (url) modal("معاينة صورة التقييم", '<div class="review-image-full"><img src="' + esc(url) + '" alt="صورة مرفقة بالتقييم"></div><button class="btn" type="button" data-action="close-modal">إغلاق</button>');
      }
      else if (action === "preview-product-image") {
        const url = target.dataset.url || "";
        if (url) modal("معاينة صورة المنتج", '<div class="review-image-full"><img src="' + esc(url) + '" alt="صورة المنتج"></div><button class="btn" type="button" data-action="close-modal">إغلاق</button>');
      }
      else if (action === "remove-product-image") {
        const input = target.closest("form")?.querySelector('input[type="file"][name="productImages"]');
        const index = Number(target.dataset.index);
        if (input && Array.isArray(input._souqPreparedImages) && Number.isInteger(index)) {
          input._souqPreparedImages.splice(index, 1);
          renderProductImagePreviews(input);
        }
      }
      else if (action === "remove-review-image") {
        const input = document.getElementById("review-images-input");
        const index = Number(target.dataset.index);
        if (input && Array.isArray(input._souqPreparedImages) && Number.isInteger(index)) {
          input._souqPreparedImages.splice(index, 1);
          renderReviewImagePreviews(input);
        }
      }
      else if (action === "add-address") showAddressForm();
      else if (action === "edit-address") {
        const address = state.addresses.find((item) => item.id === target.dataset.id);
        if (address) showAddressForm(address);
      }
      else if (action === "set-default-address") {
        await api("/api/addresses", { method: "PATCH", body: { id: target.dataset.id, action: "setDefault" } });
        await loadPrivateData();
        render();
        toast("تم تعيين عنوان التوصيل الافتراضي.");
      }
      else if (action === "delete-address") {
        if (!window.confirm("هل تريد حذف عنوان التوصيل هذا؟")) return;
        await api("/api/addresses", { method: "DELETE", body: { id: target.dataset.id } });
        await loadPrivateData();
        render();
        toast("تم حذف العنوان.");
      }
      else if (action === "review-login") showLogin();
      else if (action === "report-review") {
        if (!state.user) { showLogin(); return; }
        modal("الإبلاغ عن تقييم", "<p class=\"muted\">سيُراجع البلاغ من فريق الإشراف. يُخفى التقييم مؤقتاً فقط عند بلوغ ثلاثة بلاغات مفتوحة من عملاء مختلفين.</p>" +
          "<form id=\"product-review-report-form\" class=\"form-grid\">" +
          "<input type=\"hidden\" name=\"reviewId\" value=\"" + esc(target.dataset.id) + "\">" +
          "<div class=\"field full\"><label>سبب البلاغ</label><select name=\"reason\" required><option value=\"spam\">إعلان أو محتوى مزعج</option><option value=\"offensive\">محتوى مسيء</option><option value=\"irrelevant\">لا علاقة له بالمنتج</option><option value=\"fake\">تقييم مزيّف</option><option value=\"other\">سبب آخر</option></select></div>" +
          "<div class=\"field full\"><label>تفاصيل إضافية (اختياري)</label><textarea name=\"details\" maxlength=\"500\" placeholder=\"وضّح سبب البلاغ...\"></textarea></div>" +
          "<div class=\"field full\"><button class=\"btn\" type=\"submit\">إرسال البلاغ</button></div></form>");
      }
      else if (action === "logout") {
        try { await api("/api/auth", { method: "POST", body: { action: "logout" } }); } catch (error) { console.warn(error); }
        clearAuth(); toast("تم تسجيل الخروج."); await openRoute("home");
      }
      else if (action === "toggle-language") {
        state.language = state.language === "ar" ? "en" : "ar";
        localStorage.setItem(LANG_KEY, state.language); syncHeader(); render();
      }
      else if (action === "category") {
        state.category = target.dataset.category || "all";
        state.subcategory = "";
        await loadProducts(); render();
      }
      else if (action === "subcategory") {
        state.subcategory = target.dataset.subcategory || "";
        await loadProducts(); render();
      }
      else if (action === "product") await showProduct(target.dataset.id);
      else if (action === "quick-add") {
        const product = state.products.find((item) => item.id === target.dataset.id);
        if (product?.variants?.length) await showProduct(target.dataset.id);
        else await addToCart(target.dataset.id);
      }
      else if (action === "detail-add") {
        if (state.product?.variants?.length && !state.selectedVariantId) { toast("اختر المقاس واللون أولاً.", true); return; }
        await addToCart(target.dataset.id, state.selectedSize, state.selectedColor, state.selectedVariantId);
      }
      else if (action === "select-size" || action === "select-color") {
        if (action === "select-size") state.selectedSize = target.dataset.value || "";
        else state.selectedColor = target.dataset.value || "";
        modalRoot.querySelectorAll(`[data-action="${action}"]`).forEach(btn=>btn.classList.toggle("selected",btn===target));
      }
      else if (action === "select-variant") {
        state.selectedVariantId = target.dataset.variantId || "";
        state.selectedSize = target.dataset.size || "";
        state.selectedColor = target.dataset.color || "";
        modalRoot.querySelectorAll('[data-action="select-variant"]').forEach(btn=>btn.classList.toggle("selected",btn===target));
      }
      else if (action === "favorite") await toggleFavorite(target.dataset.id);
      else if (action === "cart-qty") await changeCartQuantity(target.dataset.id, Number(target.dataset.delta || 0));
      else if (action === "cart-remove") await removeCartItem(target.dataset.id);
      else if (action === "retry-guest-cart") { const result = await mergeGuestCart(); await refreshCart(); render(); toast(result.failed ? `بقي ${result.failed} عنصر محفوظاً محلياً.` : `تم دمج ${result.merged} عنصر في سلة حسابك.`); }
      else if (action === "show-checkout") await showCheckout();
      else if (action === "request-store") showRequestStore();
      else if (action === "create-store") showCreateStoreForm();
      else if (action === "edit-store-product") {
        const product=state.products.find(p=>p.id===target.dataset.productId);
        if (!product) throw new Error("تعذر العثور على المنتج المطلوب تعديله.");
        showProductEditor(product);
      }
      else if (action === "reload-team") { await loadSellerTeam(); render(); }
      else if (action === "toggle-team-delegation") {
        await api("/api/team",{method:"PATCH",body:{action:"delegation",storeId:state.user.primaryWorkspaceId,enabled:target.dataset.enabled==="true"}});
        await loadSellerTeam(); render(); toast(target.dataset.enabled==="true"?"تم تفعيل تفويض الفريق.":"تم إيقاف تفويض الفريق.");
      }
      else if (action === "team-toggle") {
        await api("/api/team",{method:"PATCH",body:{action:"active",memberId:target.dataset.memberId,isActive:target.dataset.active==="true"}});
        await loadSellerTeam(); render(); toast("تم تحديث حالة عضو الفريق.");
      }
      else if (action === "team-edit-permissions") {
        const member=(state.storeTeam||[]).find(m=>(m.id||m.member_id)===target.dataset.memberId);
        if (!member) throw new Error("تعذر العثور على عضو الفريق.");
        showTeamPermissions(member);
      }
      else if (action === "submit-payment-proof") {
        const order=state.orders.find(o=>o.id===target.dataset.orderId);
        if (!order) throw new Error("تعذر العثور على الطلب.");
        showPaymentProof(order);
      }
      else if (action === "request-return") showReturnForm(target.dataset.orderId,target.dataset.itemId);
      else if (action === "load-system-admins") {
        if (!isDeveloper()) throw new Error("هذه العملية متاحة لمطور النظام فقط.");
        state.admin=await api("/api/admin");
        render();
      }
      else if (action === "set-system-admin") {
        if (!isDeveloper()) throw new Error("هذه العملية متاحة لمطور النظام فقط.");
        await api("/api/admin",{method:"POST",body:{
          action:"setSystemAdmin",userId:target.dataset.userId,enabled:target.dataset.enabled==="true",
        }});
        state.admin=await api("/api/admin");
        render();
        toast(target.dataset.enabled==="true"?"تم تعيين مدير النظام وتسجيل الصلاحية.":"تم سحب صلاحيات مدير النظام.");
      }
      else if (action === "shipment-status") {
        await api("/api/shipments",{method:"PATCH",body:{id:target.dataset.id,status:target.dataset.status}});
        await loadShipments();
        render();
        toast("تم تحديث حالة الشحنة.");
      }
      else if (action === "open-store") {
        state.storeSlug = target.dataset.slug || "";
        state.category = "all";
        state.route = "home";
        await openRoute("home");
        main.scrollIntoView({ behavior: "smooth" });
      }
      else if (action === "scroll-products") document.getElementById("products-section")?.scrollIntoView({ behavior: "smooth" });
      else if (action === "adjust-inventory") {
        const quantityInput = document.getElementById(target.dataset.qtyId);
        const noteInput = document.getElementById(target.dataset.noteId);
        const amount = Number(quantityInput?.value);
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000) {
          toast("أدخل كمية صحيحة بين 1 و10,000.", true);
          return;
        }
        const delta = amount * (Number(target.dataset.sign) < 0 ? -1 : 1);
        const productId = target.dataset.productId || "";
        const variantId = target.dataset.variantId || null;
        const note = String(noteInput?.value || "تسوية من مساحة المتجر").trim().slice(0, 300);
        try {
          const result = await api("/api/products", {
            method: "PATCH",
            body: { action: "adjustVariantStock", id: productId, variantId, delta, note },
          });
          await Promise.all([loadProducts(), loadInventoryDiscrepancies()]);
          render();
          toast(`تم ${delta > 0 ? "زيادة" : "نقص"} المخزون. الرصيد الجديد: ${Number(result.stockQuantity)} قطعة.`);
        } catch (error) {
          renderStatusError(error);
        }
      }
      else if (action === "reload-seller") { await Promise.all([loadProducts("store"), refreshOrders(true), loadInventoryDiscrepancies()]); render(); }
      else if (action === "reload-inventory-report") { await loadInventoryDiscrepancies(); render(); }
      else if (action === "reload-admin") { state.admin = await api("/api/admin"); await loadAdminReviews(); render(); }
      else if (action === "record-commission") {
        if (!state.admin?.commissionTotals?.available) state.admin=await api("/api/admin");
        const reports=(state.admin?.commissionReports||[]).filter(r=>Number(r.pendingCommission)>0);
        const selected=target.dataset.storeId || reports[0]?.storeId || "";
        if (!reports.length) { toast("لا توجد عمولات مستحقة قابلة للتحصيل حالياً.",true); return; }
        const report=reports.find(r=>r.storeId===selected) || reports[0];
        modal("تسجيل تحصيل عمولة", `<div class="notice">المتجر: <b>${esc(report.storeName)}</b><br>الرصيد المتاح: <b>${money(report.pendingCommission)}</b></div><form id="commission-collection-form" class="form-grid"><div class="field full"><label>المتجر</label><select name="storeId" required>${reports.map(r=>`<option value="${esc(r.storeId)}" ${r.storeId===report.storeId?"selected":""}>${esc(r.storeName)} — ${money(r.pendingCommission)}</option>`).join("")}</select></div><div class="field full"><label>المبلغ المستلَم</label><input name="amount" type="number" min="0.01" max="${Number(report.pendingCommission)}" step="0.01" value="${Number(report.pendingCommission)}" required><small class="muted">يمكن تسجيل تحصيل جزئي، وسيتم توزيعه تلقائياً على أقدم الطلبات المؤهلة.</small></div><div class="field full"><label>رقم الإيصال / المرجع (اختياري)</label><input name="referenceNo" maxlength="120"></div><div class="field full"><label>ملاحظات (اختياري)</label><textarea name="notes" maxlength="500"></textarea></div><div class="field full"><button class="btn" type="submit">حفظ التحصيل وتوزيعه</button></div></form>`);
        const storeSelect=modalRoot.querySelector('select[name="storeId"]');
        storeSelect?.addEventListener("change",()=>{
          const next=reports.find(r=>r.storeId===storeSelect.value);
          const amount=modalRoot.querySelector('input[name="amount"]');
          if (next && amount) { amount.max=String(next.pendingCommission); amount.value=String(next.pendingCommission); }
        });
      }
      else if (action === "moderate-product-review") {
        const decision = target.dataset.decision || "";
        if (decision === "reject" && !window.confirm("سيتم حذف التقييم المعلّق نهائياً. هل تريد المتابعة؟")) return;
        const result = await api("/api/admin", {
          method: "POST",
          body: { action: "moderateReview", reviewId: target.dataset.id, decision },
        });
        await loadAdminReviews();
        render();
        toast(result.message || (decision === "approve" ? "تم اعتماد التقييم." : "تم رفض التقييم."));
      }
      else if (action === "retry") await openRoute(state.route);
      else if (action === "review-request") {
        const approve = target.dataset.approve === "true";
        await api("/api/admin", { method: "POST", body: { action: "reviewRequest", requestId: target.dataset.id, approve, note: "تمت المراجعة من لوحة الإدارة" } });
        toast(approve ? "تم اعتماد الطلب." : "تم رفض الطلب.");
        state.admin = await api("/api/admin"); render();
      }
      else if (action === "order-status") {
        await api("/api/orders", { method: "PATCH", body: { id: target.dataset.id, status: target.dataset.status } });
        await refreshOrders(true); render(); toast("تم تحديث حالة الطلب.");
      }
      else if (action === "mark-notification") {
        await api("/api/notifications", { method: "PATCH", body: { id: target.dataset.id } });
        const data = await api("/api/notifications"); state.notifications = data.notifications||[]; state.unread=Number(data.unread||0); syncHeader(); render();
      }
      else if (action === "mark-all-read") {
        await api("/api/notifications", { method: "PATCH", body: {} });
        const data = await api("/api/notifications"); state.notifications = data.notifications||[]; state.unread=Number(data.unread||0); syncHeader(); render();
      }
    } catch (error) { renderStatusError(error); }
  });

  document.addEventListener("change", (event) => {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) return;
    if (select.id === "product-category") {
      updateProductSubcategories(select.closest("#product-form"), select.value);
      return;
    }
    if (select.id === "catalog-sort") {
      state.sortBy = select.value || "newest";
      render();
      return;
    }
    if (select.id !== "checkout-saved-address") return;
    const address = state.addresses.find((item) => item.id === select.value);
    const form = select.closest("form");
    if (!form) return;
    const fields = {
      "checkout-name": address?.recipientName || state.user?.name || "",
      "checkout-phone": address?.phone || state.user?.phone || "",
      "checkout-city": address?.city || "",
      "checkout-district": address?.district || "",
      "checkout-address": address?.addressLine || "",
      "checkout-landmark": address?.landmark || "",
    };
    for (const [id, value] of Object.entries(fields)) {
      const field = form.querySelector("#" + id);
      if (field) field.value = value;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modalRoot.querySelector("[data-modal-backdrop]")) modalRoot.innerHTML = "";
  });

  document.addEventListener("input", (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    const form = field.closest("#login-form, #signup-form");
    const feedback = form?.querySelector("[data-form-feedback]");
    if (feedback && !feedback.hidden) { feedback.hidden = true; feedback.textContent = ""; }
  });

  document.addEventListener("change", async (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;
    const isProductInput = input.id === "product-images-input" || input.id === "edit-product-images-input";
    const isReviewInput = input.id === "review-images-input";
    if (!isProductInput && !isReviewInput) return;

    const selected = Array.from(input.files || []);
    input.value = "";
    if (!selected.length) return;
    const existing = Array.isArray(input._souqPreparedImages) ? input._souqPreparedImages : [];
    if (existing.length + selected.length > 3) {
      toast(isProductInput ? "يمكن إضافة ثلاث صور كحد أقصى لكل منتج." : "يمكن إرفاق ثلاث صور كحد أقصى لكل تقييم.", true);
      return;
    }

    const form = input.closest("form");
    const submit = form?.querySelector('[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      const prepared = [];
      for (const file of selected) {
        if (!file.type || !file.type.startsWith("image/")) {
          throw new Error("اختر ملف صورة من ألبوم الهاتف أو ملفات الصور.");
        }
        if (file.size > 8 * 1024 * 1024) throw new Error("حجم الصورة الأصلية أكبر من 8 ميغابايت.");
        prepared.push(await compressReviewPhoto(file));
      }
      const totalBytes = [...existing, ...prepared].reduce((sum, url) => sum + Math.ceil(url.length * 0.75), 0);
      const maxTotalBytes = isProductInput ? 4_800_000 : 3_900_000;
      if (totalBytes > maxTotalBytes) throw new Error("إجمالي الصور المضغوطة كبير. أزل صورة أو اختر صوراً أصغر.");
      input._souqPreparedImages = [...existing, ...prepared];
      if (isProductInput) renderProductImagePreviews(input);
      else renderReviewImagePreviews(input);
      toast("تم تجهيز الصور ومعاينتها. ستُرفع عند حفظ النموذج.");
    } catch (error) {
      toast(error.message || "تعذر تجهيز الصور للرفع.", true);
    } finally {
      if (submit) submit.disabled = false;
    }
  });

  document.addEventListener("submit", async (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    const submit = form.querySelector('[type="submit"]');
    if (submit) { submit.disabled = true; submit.dataset.original = submit.textContent; submit.textContent = "جارٍ التنفيذ..."; }
    try {
      if (form.id === "product-review-report-form") {
        const result = await api("/api/reviews", {
          method: "POST",
          body: { action: "report", reviewId: String(values.reviewId || ""), reason: String(values.reason || ""), details: String(values.details || "").trim() },
        });
        modal("تم استلام البلاغ", "<div class=\"success-box\">" + esc(result.message || "تم إرسال البلاغ إلى فريق الإشراف.") + "</div><button class=\"btn\" type=\"button\" data-action=\"close-modal\">إغلاق</button>");
        toast(result.message || "تم إرسال البلاغ.");
        if (result.hidden && state.product?.id) await showProduct(state.product.id);
      }
      else if (form.id === "product-review-form") {
        const result = await api("/api/reviews", {
          method: "POST",
          body: {
            productId: String(values.productId || ""),
            orderId: String(values.orderId || ""),
            rating: Number(values.rating || 0),
            comment: String(values.comment || "").trim(),
          },
        });
        toast(result.message || "تم إرسال التقييم.");
        if (state.product?.id) await showProduct(state.product.id);
      }
      else if (form.id === "search-form") {
        state.search = document.getElementById("global-search").value || "";
        await loadProducts();
        if (state.route !== "home" && !["offers","stores"].includes(state.route)) state.route="home";
        render();
      }
      else if (form.id === "address-form") {
        const body = {
          id: String(values.id || ""),
          recipientName: String(values.recipientName || ""),
          phone: String(values.phone || ""),
          city: String(values.city || ""),
          district: String(values.district || ""),
          addressLine: String(values.addressLine || ""),
          landmark: String(values.landmark || ""),
          isDefault: values.isDefault === "true",
        };
        const editing = !!body.id;
        const result = await api("/api/addresses", {
          method: editing ? "PATCH" : "POST",
          body,
        });
        modalRoot.innerHTML = "";
        await loadPrivateData();
        render();
        toast(editing ? "تم تحديث عنوان التوصيل." : "تم حفظ عنوان التوصيل.");
      }
      else if (form.id === "profile-form") {
        const body = {
          fullName:String(values.fullName || "").trim(),
          phone:String(values.phone || "").trim(),
          preferredLanguage:String(values.preferredLanguage || "ar"),
          preferredTheme:String(values.preferredTheme || "teal"),
          genderCode:String(values.genderCode || ""),
          governorateCode:String(values.governorateCode || ""),
        };
        const result = await api("/api/profile",{method:"PATCH",body});
        if (result.profile) state.user = result.profile;
        else {
          const me = await api("/api/auth");
          state.user = me.user || state.user;
        }
        syncHeader(); render(); toast("تم تحديث بيانات الحساب بنجاح.");
      }
      else if (form.id === "avatar-form") {
        const file = form.querySelector('input[name="avatar"]')?.files?.[0];
        if (!file) throw new Error("اختر صورة شخصية من الهاتف أولاً.");
        if (file.size < 1 || file.size > 3*1024*1024) throw new Error("حجم الصورة يجب ألا يتجاوز 3 ميجابايت.");
        const formData = new FormData();
        formData.append("avatar",file);
        const result = await api("/api/profile/avatar",{method:"POST",body:formData});
        state.user.avatarUrl = result.avatarUrl || state.user.avatarUrl;
        render(); toast("تم تحديث الصورة الشخصية.");
      }
      else if (form.id === "password-form") {
        const password = String(values.newPassword || "");
        const confirmPassword = String(values.confirmPassword || "");
        if (password.length < 10 || password.length > 128) throw new Error("كلمة المرور يجب أن تكون من 10 إلى 128 حرفاً.");
        if (password !== confirmPassword) throw new Error("تأكيد كلمة المرور غير مطابق.");
        await api("/api/profile/password",{method:"POST",body:{password}});
        form.reset();
        toast("تم تحديث كلمة المرور بنجاح.");
      }
      else if (form.id === "login-form") {
        const email = String(values.email || "").trim();
        const password = String(values.password || "");
        if (!email || !password) throw new Error("أدخل البريد الإلكتروني وكلمة المرور للمتابعة.");
        const data = await api("/api/auth", { method: "POST", body: { action: "login", email, password } });
        if (!data.user || !data.token) throw new Error("لم تكتمل جلسة الدخول. أعد المحاولة.");
        setAuth(data);
        modalRoot.innerHTML = "";
        await mergeGuestCart();
        await loadPrivateData();
        toast(`مرحباً ${data.user?.name || "بك"}`);
        await openRoute("home");
      }
      else if (form.id === "signup-form") {
        const name = String(values.name || "").trim();
        const email = String(values.email || "").trim();
        const phone = String(values.phone || "").trim();
        const password = String(values.password || "");
        const confirmPassword = String(values.confirmPassword || "");
        const phoneDigits = phone.replace(/\D/g, "");
        if (name.length < 2) throw new Error("يرجى إدخال الاسم الكامل بشكل صحيح.");
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("أدخل بريداً إلكترونياً صحيحاً.");
        if (phoneDigits.length < 8 || phoneDigits.length > 15) throw new Error("أدخل رقم هاتف صحيحاً مع مفتاح الدولة.");
        if (password.length < 10 || password.length > 128) throw new Error("اجعل كلمة المرور من 10 إلى 128 حرفاً.");
        if (password !== confirmPassword) throw new Error("كلمتا المرور غير متطابقتين. راجعهما قبل إنشاء الحساب.");
        state.pendingVerificationEmail = email;
        const data = await api("/api/auth", { method: "POST", body: { action: "signup", name, email, password, phone, role: "customer" } });
        if (data.requiresEmailVerification || !data.token) {
          modal("تحقق من بريدك الإلكتروني", `<div class="notice">${esc(data.message || "تم إنشاء طلب الحساب. تحقق من البريد الإلكتروني لإكمال التسجيل.")}</div><p>افتح رسالة التأكيد في بريدك، وتحقق من مجلد الرسائل غير المرغوبة عند الحاجة. بعد التأكيد ارجع إلى التطبيق وسجّل الدخول.</p><div class="form-actions"><button class="btn" type="button" data-action="resend-confirmation">إعادة إرسال رسالة التأكيد</button><button class="btn soft" type="button" data-action="close-modal">إغلاق</button></div>`);
          return;
        }
        if (!data.user) throw new Error("تم إنشاء الهوية ولكن لم تكتمل بيانات الحساب. تحقق من بريدك ثم أعد المحاولة.");
        setAuth(data);
        modalRoot.innerHTML = "";
        await mergeGuestCart();
        await loadPrivateData();
        toast("تم إنشاء الحساب. راجع حالة الاعتماد من صفحة حسابي.");
        await openRoute("account");
      }
      else if (form.id === "request-store-form") {
        await api("/api/admin", { method: "POST", body: { action: "requestMerchant", storeName: values.storeName, city: values.city } });
        const me = await api("/api/auth"); state.user = me.user || state.user; modalRoot.innerHTML = ""; syncHeader(); toast("تم إرسال طلب المتجر للمراجعة."); await openRoute("account");
      }
      else if (form.id === "checkout-form") {
        const result = await api("/api/orders", { method: "POST", body: {
          customerName: values.customerName, phone: values.phone, city: values.city,
          district: values.district, address: values.address, landmark: values.landmark,
          customerNote: values.customerNote, paymentMethod: values.paymentMethod,
          shippingMethod: values.shippingMethod,
        } });
        modalRoot.innerHTML = "";
        state.guestCart = [];
        localStorage.removeItem(GUEST_CART_KEY);
        state.paymentProofQueue = (result.orders || []).filter(order=>order.requiresPaymentProof);
        await refreshCart();
        await refreshOrders(false);
        if (state.paymentProofQueue.length) {
          const next=state.paymentProofQueue[0];
          showPaymentProof(next);
          toast("تم إنشاء الطلبات. أرسل إثبات التحويل لكل متجر حتى تتم مراجعته.");
        } else {
          toast(`تم إرسال ${result.orders?.length || 1} طلب بنجاح.`);
          await openRoute("orders");
        }
      }
      else if (form.id === "payment-proof-form") {
        const orderId=String(values.orderId || "");
        const receipt=form.querySelector('input[name="receipt"]')?.files?.[0] || null;
        const formData=new FormData();
        formData.append("orderId",orderId);
        formData.append("referenceNo",String(values.referenceNo||""));
        if (receipt) formData.append("receipt",receipt);
        await api("/api/payments",{method:"POST",body:formData});
        state.paymentProofQueue=(state.paymentProofQueue||[]).filter(o=>o.id!==orderId);
        if (state.paymentProofQueue.length) {
          modalRoot.innerHTML="";
          showPaymentProof(state.paymentProofQueue[0]);
          toast("تم استلام الإثبات. أرسل إثبات الطلب التالي.");
        } else {
          state.paymentProofQueue=[];
          modalRoot.innerHTML="";
          toast("تم إرسال إثبات الدفع للمراجعة. لن يتغير الدفع إلى معتمد إلا بعد التحقق.");
          await openRoute("orders");
        }
      }
      else if (form.id === "return-form") {
        await api("/api/returns",{method:"POST",body:{
          orderId:values.orderId,orderItemId:values.orderItemId,
          reasonCode:values.reasonCode,details:values.details,
        }});
        modalRoot.innerHTML="";
        await loadReturns();
        await openRoute("orders");
        toast("تم إرسال طلب الإرجاع للمراجعة.");
      }
      else if (form.id === "store-create-form") {
        const result=await api("/api/stores",{method:"POST",body:{
          name:values.name,phone:values.phone,city:values.city,address:values.address,
          description:values.description,currencyCode:values.currencyCode,sellerTypeCode:values.sellerTypeCode,
        }});
        if (result.user) state.user=result.user;
        else { const me=await api("/api/auth"); state.user=me.user || state.user; }
        modalRoot.innerHTML=""; syncHeader(); toast("تم إنشاء المتجر وإعداد مساحة المالك."); await openRoute("seller");
      }
      else if (form.id === "team-member-form") {
        const checked=[...form.querySelectorAll('input[name="permissions"]:checked')].map(x=>x.value);
        await api("/api/team",{method:"POST",body:{storeId:state.user.primaryWorkspaceId,email:values.email,memberRole:values.memberRole,permissions:checked.length?checked:null}});
        await loadSellerTeam(); modalRoot.innerHTML=""; render(); toast("تم إضافة الموظف إلى فريق المتجر.");
      }
      else if (form.id === "team-permissions-form") {
        const checked=[...form.querySelectorAll('input[name="permissions"]:checked')].map(x=>x.value);
        await api("/api/team",{method:"PATCH",body:{action:"permissions",memberId:values.memberId,permissions:checked}});
        await loadSellerTeam(); modalRoot.innerHTML=""; render(); toast("تم تحديث صلاحيات عضو الفريق.");
      }
      else if (["product-form","product-edit-form"].includes(form.id)) {
        const category = values.category || "clothes";
        const categorySlug = String(values.categorySlug || ({ clothes:"women-dresses", shoes:"women-shoes", bags:"handbags", furnishings:"home-furnishings", home:"home-kitchen", cosmetics:"health-beauty", accessories:"accessories" }[category] || "women-dresses"));
        const categoryLabel = PRODUCT_SUBCATEGORIES[category]?.find(([slug]) => slug === categorySlug)?.[1] || ({ clothes:"ملابس وأزياء", shoes:"أحذية", bags:"حقائب وشنط", furnishings:"مفروشات وأثاث", home:"أدوات منزلية", cosmetics:"جمال وعطور وعناية", accessories:"إكسسوارات" }[category] || "منتجات متنوعة");
        const variantLines = String(values.variantsText || "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
        const variants = variantLines.map((line, index) => {
          const parts = line.split("|").map(part => part.trim());
          if (parts.length < 3 || parts.length > 7) throw new Error(`صيغة التركيبة رقم ${index + 1} غير صحيحة. استخدم: المقاس | اللون | الكمية | HEX | SKU | Barcode | Price`);
          const sizeLabel = parts[0] === "-" ? "" : parts[0];
          const colorLabel = parts[1] === "-" ? "" : parts[1];
          const stockQuantity = Number(parts[2]);
          const colorHex = parts[3] || "";
          const sku = parts[4] || "";
          const barcode = parts[5] || "";
          const priceOverride = parts[6] ? Number(parts[6]) : null;
          if (priceOverride !== null && (!Number.isFinite(priceOverride) || priceOverride <= 0)) throw new Error(`السعر الخاص للتركيبة رقم ${index + 1} غير صحيح.`);
          if ((!sizeLabel && !colorLabel) || !/^\d+$/.test(parts[2]) || !Number.isSafeInteger(stockQuantity) || stockQuantity < 0) {
            throw new Error(`راجع المقاس واللون والكمية في السطر رقم ${index + 1}.`);
          }
          if (colorHex && !/^#[0-9A-Fa-f]{6}$/.test(colorHex)) throw new Error(`رمز اللون في السطر رقم ${index + 1} يجب أن يكون مثل #222222.`);
          return { sizeLabel: sizeLabel || null, colorLabel: colorLabel || null, stockQuantity, colorHex: colorHex || null, sku: sku || null, barcode: barcode || null, priceOverride };
        });
        if (variants.length > 100) throw new Error("الحد الأعلى 100 تركيبة للمنتج.");
        const totalStock = variants.reduce((sum, item) => sum + item.stockQuantity, 0);
        const imageInput = form.querySelector('input[type="file"][name="productImages"]');
        const imageDataUrls = Array.isArray(imageInput?._souqPreparedImages) ? imageInput._souqPreparedImages : [];
        const created = await api("/api/products", { method: "POST", body: {
          id:values.id || null,storeId:state.user?.primaryWorkspaceId,title:values.title,nameEn:values.nameEn,
          description:values.description,descriptionEn:values.descriptionEn,price:values.price,oldPrice:values.oldPrice,
          stock:variants.length?totalStock:values.stock,category,categorySlug,categoryName:categoryLabel,
          imageUrl:values.imageUrl,imageDataUrls,sizes:values.sizes,colors:values.colors,variants,
          brand:values.brand,sku:values.sku,barcode:values.barcode,genderCode:values.genderCode,
          ageGroupCode:values.ageGroupCode,material:values.material,tags:String(values.tags||"").split(",").map(x=>x.trim()).filter(Boolean),
          lowStockThreshold:Number(values.lowStockThreshold ?? 3),
        } });
        await loadProducts("store");
        const baseMessage = variants.length ? `تم حفظ المنتج و${variants.length} تركيبة مخزون بإجمالي ${totalStock} قطعة.` : "تم حفظ المنتج.";
        const imageMessage = Number(created.uploadedImageCount || 0) ? ` وتم رفع ${Number(created.uploadedImageCount)} صور من الهاتف.` : "";
        toast((values.id?"تم تحديث المنتج. ":"")+baseMessage + imageMessage);
        await openRoute("seller");
      }
      else if (form.id === "commission-collection-form") {
        const result=await api("/api/admin",{method:"POST",body:{
          action:"recordCommissionCollection",storeId:String(values.storeId||""),
          amount:Number(values.amount),referenceNo:String(values.referenceNo||"").trim(),
          notes:String(values.notes||"").trim(),
        }});
        modalRoot.innerHTML="";
        state.admin=await api("/api/admin");
        render();
        const allocationCount=Array.isArray(result.collection?.allocations)?result.collection.allocations.length:0;
        toast(`تم تسجيل التحصيل وتوزيعه على ${allocationCount} طلب.`);
      }
      else if (form.id === "platform-grant-form") {
        await api("/api/admin", { method: "POST", body: { action: "grantPlatformPermission", userId: values.userId, permissionCode: values.permissionCode, allowed: values.allowed === "true" } });
        state.admin = await api("/api/admin"); toast("تم تحديث صلاحية مدير المنصة."); render();
      }
    } catch (error) {
      if (form.id === "login-form" || form.id === "signup-form") {
        const feedback = form.querySelector("[data-form-feedback]");
        if (feedback) { feedback.textContent = error.message || "تعذر إكمال العملية. راجع البيانات وحاول مرة أخرى."; feedback.hidden = false; }
        else toast(error.message || "تعذر إكمال العملية.", true);
      } else renderStatusError(error);
    }
    finally {
      if (submit) {
        submit.disabled = false;
        submit.textContent = submit.dataset.original || (form.id === "login-form" ? "دخول" : form.id === "signup-form" ? "إنشاء الحساب" : "إرسال");
      }
    }
  });

  async function boot() {
    document.getElementById("year").textContent = String(new Date().getFullYear());
    syncHeader();
    try {
      await api("/health");
      await loadSession();
      if (state.user) {
        await mergeGuestCart();
        await loadPrivateData();
      }
      await openRoute("home");
    } catch (error) {
      renderError(`تعذر الاتصال بخدمة التطبيق. تحقق من الإنترنت ثم أعد المحاولة. ${error.message || ""}`);
    }
  }

  boot();
})();

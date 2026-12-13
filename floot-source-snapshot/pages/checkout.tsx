import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowLeft, CheckCircle2, CreditCard, PackageCheck, ShieldCheck, Truck, Upload, Wallet } from "lucide-react";
import { useAuth } from "../helpers/useAuth";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Textarea } from "../components/Textarea";
import { getPaymentMethods } from "../endpoints/payments/methods_GET.schema";
import { postCreateOrder } from "../endpoints/orders/create_POST.schema";
import { postReceiptUploadUrl } from "../endpoints/payments/receipt-upload-url_POST.schema";
import { postSubmitReceipt } from "../endpoints/payments/submit-receipt_POST.schema";
import styles from "./checkout.module.css";
import { UserRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";

type CartLine = { productId: string | number; variantId?: string; titleAr: string; titleEn: string; price: number; storeAr: string; storeEn: string; size: string; color: string; quantity: number };
type PaymentMethod = { id: string; provider: string; nameAr: string; nameEn: string; accountName: string | null; accountNumber: string | null; instructionsAr: string | null; instructionsEn: string | null; currency: string };
type PaymentInstructions = { provider: string; nameAr: string; nameEn: string; accountName: string | null; accountNumber: string | null; instructionsAr: string | null; instructionsEn: string | null };
type OrderResult = { order: { id: string; orderNumber: string; subtotal: string; shippingTotal: string; total: string; currency: string; paymentStatus: string; status: string }; paymentInstructions: PaymentInstructions | null };

const readCart = (): CartLine[] => {
  try { return JSON.parse(localStorage.getItem("souq-style-cart") || "[]") as CartLine[]; }
  catch { return []; }
};

function CheckoutPageContent() {
  const { authState } = useAuth();
  const { language: lang, setLanguage: setLang, en } = useAppLanguage();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [selectedMethodId, setSelectedMethodId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash_on_delivery" | "online">("cash_on_delivery");
  const [recipientName, setRecipientName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [orderResult, setOrderResult] = useState<OrderResult | null>(null);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setCart(readCart());
    getPaymentMethods().then((result) => {
      setMethods(result.methods);
      if (result.methods.length) setSelectedMethodId(result.methods[0].id);
    }).catch((err) => console.warn("Payment methods unavailable", err));
  }, []);

  const liveCart = cart.filter((line) => typeof line.productId === "string" && Boolean(line.variantId));
  const previewCart = cart.length - liveCart.length;
  const subtotalPreview = liveCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const clearCart = () => {
    setCart([]);
    localStorage.removeItem("souq-style-cart");
  };

  const placeOrder = async (event: React.FormEvent) => {
    event.preventDefault(); setError(""); setNotice("");
    if (!liveCart.length) { setError(en ? "Your bag has no live products yet." : "لا تحتوي السلة على منتجات منشورة قابلة للشراء بعد."); return; }
    if (paymentMethod === "online" && !selectedMethodId) { setError(en ? "No electronic transfer option is active yet." : "لا توجد وسيلة دفع إلكتروني مفعّلة حتى الآن."); return; }
    setBusy(true);
    try {
      const result = await postCreateOrder({
        lines: liveCart.map((line) => ({ productId: String(line.productId), variantId: String(line.variantId), quantity: line.quantity })),
        paymentMethod,
        onlineMethodId: paymentMethod === "online" ? selectedMethodId : null,
        address: { recipientName, phone, city, area, streetAddress, notes },
        buyerNote: "",
      });
      setOrderResult(result);
      clearCart();
      if (paymentMethod === "cash_on_delivery") {
        setNotice(en ? "Your order was placed. The seller will confirm it before dispatch." : "تم إنشاء طلبك بنجاح. سيقوم البائع بتأكيده قبل الشحن.");
      } else {
        setNotice(en ? "Order created. Transfer the amount below, then upload your receipt for review." : "تم إنشاء الطلب. حوّل المبلغ الموضح أدناه، ثم ارفع الإيصال لمراجعته.");
      }
    } catch (err) { setError(err instanceof Error ? err.message : (en ? "Could not place order." : "تعذر إنشاء الطلب.")); }
    finally { setBusy(false); }
  };

  const submitReceipt = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!orderResult || !receipt) return;
    setReceiptBusy(true); setError(""); setNotice("");
    try {
      const upload = await postReceiptUploadUrl({ orderId: orderResult.order.id, contentType: receipt.type as "image/jpeg" | "image/png" | "image/webp" | "application/pdf", sizeBytes: receipt.size });
      const uploaded = await fetch(upload.presignedUrl, { method: "PUT", headers: upload.headers, body: receipt });
      if (!uploaded.ok) throw new Error(en ? "Receipt upload failed. Try again." : "فشل رفع الإيصال، حاول مجددًا.");
      await postSubmitReceipt({ orderId: orderResult.order.id, filename: upload.filename });
      setNotice(en ? "Receipt submitted. Payment remains pending until administrator verification." : "تم إرسال الإيصال. ستظل الدفعة بانتظار التحقق حتى تعتمدها الإدارة.");
      setReceipt(null);
    } catch (err) { setError(err instanceof Error ? err.message : (en ? "Could not submit receipt." : "تعذر إرسال الإيصال.")); }
    finally { setReceiptBusy(false); }
  };

  if (authState.type === "loading") return <main className={styles.page}><div className={styles.stateCard}>{en ? "Loading checkout…" : "جارٍ تحميل صفحة إتمام الطلب…"}</div></main>;
  if (authState.type === "unauthenticated") return <main className={styles.page} dir={en ? "ltr" : "rtl"}><div className={styles.stateCard}><h1>{en ? "Sign in to place your order" : "سجّل الدخول لإتمام الطلب"}</h1><p>{en ? "Your cart will remain saved on this device." : "ستبقى سلتك محفوظة على هذا الجهاز."}</p><Link className={styles.primaryLink} to="/login">{en ? "Sign in / Register" : "تسجيل الدخول أو إنشاء حساب"}</Link><Link className={styles.backLink} to="/">{en ? "Back to shop" : "العودة للتسوق"}</Link></div></main>;

  return (
    <main className={styles.page} dir={en ? "ltr" : "rtl"}>
      <header className={styles.header}><Link to="/" className={styles.brand}><span>S.</span> SOUQ STYLE</Link><div><button className={styles.language} onClick={() => setLang(en ? "ar" : "en")}>{en ? "العربية" : "English"}</button><Link to="/" className={styles.backLink}>{en ? <><ArrowLeft size={15}/> Back to shop</> : <><ArrowRight size={15}/> العودة للمتجر</>}</Link></div></header>
      <section className={styles.intro}><div className={styles.eyebrow}>{en ? "SECURE CHECKOUT" : "إتمام الطلب"}</div><h1>{en ? "A few details, then it's yours." : "بعض التفاصيل.. وتصبح القطعة لك."}</h1><p>{en ? "Your order total is recalculated on the server using current prices and live stock." : "يتم إعادة احتساب إجمالي طلبك والتحقق من الأسعار والمخزون على الخادم قبل إنشاء الطلب."}</p></section>
      {error && <div className={styles.error}>{error}</div>}
      {notice && <div className={styles.notice}><CheckCircle2 size={17}/>{notice}</div>}

      {orderResult ? <section className={styles.successPanel}>
        <div className={styles.successIcon}><PackageCheck size={30}/></div>
        <div className={styles.eyebrow}>{en ? "ORDER CREATED" : "تم إنشاء الطلب"}</div>
        <h2>{en ? "Thank you for shopping with us." : "شكرًا لتسوقك معنا."}</h2>
        <p>{en ? "Order number" : "رقم الطلب"} <b>#{orderResult.order.orderNumber}</b></p>
        <p className={styles.shippingNote}>{en ? "Delivery fee included" : "رسوم التوصيل المضافة"}: <b>{Number(orderResult.order.shippingTotal).toLocaleString(en ? "en-US" : "ar-YE")} {orderResult.order.currency}</b></p>
        <strong className={styles.total}>{Number(orderResult.order.total).toLocaleString(en ? "en-US" : "ar-YE")} {orderResult.order.currency}</strong>
        {paymentMethod === "online" && orderResult.paymentInstructions && <div className={styles.transferBox}>
          <h3><Wallet size={19}/>{en ? orderResult.paymentInstructions.nameEn : orderResult.paymentInstructions.nameAr}</h3>
          <dl><dt>{en ? "Account holder" : "اسم صاحب الحساب"}</dt><dd>{orderResult.paymentInstructions.accountName}</dd><dt>{en ? "Wallet / account number" : "رقم المحفظة أو الحساب"}</dt><dd className={styles.accountNumber}>{orderResult.paymentInstructions.accountNumber}</dd></dl>
          <p>{en ? orderResult.paymentInstructions.instructionsEn : orderResult.paymentInstructions.instructionsAr}</p>
          <form onSubmit={submitReceipt} className={styles.receiptForm}>
            <label>{en ? "Upload transfer receipt (image or PDF, max 6 MB)" : "ارفع إيصال التحويل (صورة أو PDF، حتى 6 ميجابايت)"}<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setReceipt(e.target.files?.[0] || null)}/></label>
            <Button type="submit" disabled={!receipt || receiptBusy}>{receiptBusy ? (en ? "Uploading…" : "جارٍ الرفع…") : (en ? "Submit receipt" : "إرسال الإيصال")}<Upload size={16}/></Button>
          </form>
        </div>}
        <div className={styles.successActions}><Link className={styles.primaryLink} to="/orders">{en ? "Track my orders" : "متابعة طلباتي"}</Link><Link className={styles.secondaryLink} to="/">{en ? "Continue shopping" : "متابعة التسوق"}</Link></div>
      </section> : <div className={styles.checkoutLayout}>
        <form className={styles.formPanel} onSubmit={placeOrder}>
          <section className={styles.formSection}><div className={styles.sectionTitle}><Truck/><div><h2>{en ? "Delivery details" : "بيانات التوصيل"}</h2><p>{en ? "Where should we send your order?" : "إلى أين نرسل طلبك؟"}</p></div></div>
            <div className={styles.formGrid}>
              <label>{en ? "Recipient name" : "اسم المستلم"}<Input required minLength={2} value={recipientName} onChange={(e) => setRecipientName(e.target.value)}/></label>
              <label>{en ? "Phone number" : "رقم الهاتف"}<Input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+967"/></label>
              <label>{en ? "City" : "المدينة"}<Input required value={city} onChange={(e) => setCity(e.target.value)} placeholder={en ? "City" : "المدينة"}/></label>
              <label>{en ? "District / area" : "الحي / المنطقة"}<Input value={area} onChange={(e) => setArea(e.target.value)}/></label>
              <label className={styles.full}>{en ? "Street and building details" : "الشارع وتفاصيل العنوان"}<Textarea required value={streetAddress} onChange={(e) => setStreetAddress(e.target.value)} rows={2}/></label>
              <label className={styles.full}>{en ? "Delivery notes (optional)" : "ملاحظات للتوصيل (اختياري)"}<Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}/></label>
            </div>
          </section>
          <section className={styles.formSection}><div className={styles.sectionTitle}><CreditCard/><div><h2>{en ? "Payment method" : "طريقة الدفع"}</h2><p>{en ? "Choose how you prefer to pay." : "اختر طريقة الدفع المناسبة لك."}</p></div></div>
            <label className={styles.paymentOption}><input type="radio" name="payment" checked={paymentMethod === "cash_on_delivery"} onChange={() => setPaymentMethod("cash_on_delivery")}/><span><b>{en ? "Cash on delivery" : "الدفع عند الاستلام"}</b><small>{en ? "Pay when your order arrives." : "ادفع عند استلام الطلب."}</small></span><Wallet size={20}/></label>
            {methods.length > 0 ? <label className={styles.paymentOption}><input type="radio" name="payment" checked={paymentMethod === "online"} onChange={() => setPaymentMethod("online")}/><span><b>{en ? "Electronic transfer" : "تحويل إلكتروني"}</b><small>{en ? "Transfer to a listed wallet or account and upload the receipt." : "حوّل إلى محفظة أو حساب معروض ثم ارفع الإيصال للتحقق."}</small></span><CreditCard size={20}/></label> : <div className={styles.paymentNotice}>{en ? "Electronic transfer is not configured yet. The administrator must add and activate an authorized merchant account." : "لم يتم إعداد الدفع الإلكتروني بعد. يجب على المدير إضافة وتفعيل حساب تاجر معتمد أولًا."}</div>}
            {paymentMethod === "online" && methods.length > 0 && <label className={styles.methodSelect}>{en ? "Choose transfer method" : "اختر وسيلة التحويل"}<select value={selectedMethodId} onChange={(e) => setSelectedMethodId(e.target.value)}>{methods.map((m) => <option key={m.id} value={m.id}>{en ? m.nameEn : m.nameAr}</option>)}</select></label>}
          </section>
          <div className={styles.safetyNote}><ShieldCheck size={17}/><span>{en ? "Your payment is not marked as paid until it is verified. We never ask for your wallet PIN." : "لن يتم تسجيل دفعتك مدفوعة قبل التحقق منها. لا نطلب منك الرقم السري للمحفظة مطلقًا."}</span></div>
          <Button type="submit" disabled={busy || !liveCart.length}>{busy ? (en ? "Placing order…" : "جارٍ إنشاء الطلب…") : (en ? "Place order" : "تأكيد الطلب")}<PackageCheck size={17}/></Button>
        </form>

        <aside className={styles.summaryPanel}><h2>{en ? "Your order" : "ملخص طلبك"}</h2>
          {liveCart.map((item, index) => <div className={styles.summaryItem} key={String(item.productId) + ":" + index}><div><b>{en ? item.titleEn : item.titleAr}</b><small>{item.size} · {item.color} · × {item.quantity}</small></div><strong>{(item.price * item.quantity).toLocaleString(en ? "en-US" : "ar-YE")}</strong></div>)}
          {previewCart > 0 && <p className={styles.previewWarning}>{en ? previewCart + " preview item(s) were excluded from checkout." : "تم استبعاد " + previewCart + " منتج تجريبي من عملية الشراء."}</p>}
          <div className={styles.summaryTotal}><span>{en ? "Products total" : "إجمالي المنتجات"}</span><b>{subtotalPreview.toLocaleString(en ? "en-US" : "ar-YE")} {en ? "YER" : "ر.ي"}</b></div>
          <p className={styles.shippingNote}>{en ? "Each store sets its delivery fee. The server includes each store's fee in checkout; delivery is free from that store when its discounted products subtotal reaches 8,000 YER." : "يحدد كل متجر رسوم توصيله، ويضيف الخادم رسوم كل متجر إلى إجمالي الطلب. يصبح التوصيل مجانيًا من ذلك المتجر عندما تبلغ قيمة منتجاته بعد الخصومات 8,000 ريال يمني."}</p>
          <div className={styles.summaryGuarantee}><ShieldCheck size={17}/>{en ? "Live stock and final price are confirmed by the server." : "يتم تأكيد المخزون والسعر النهائي من الخادم."}</div>
        </aside>
      </div>}
      <footer className={styles.footer}>SOUQ STYLE · {en ? "Thoughtfully chosen. Personally yours." : "اختيارات بعناية.. وأسلوب يشبهك."}</footer>
    </main>
  );
}

export default function CheckoutPage() {
  return <UserRoute><CheckoutPageContent /></UserRoute>;
}
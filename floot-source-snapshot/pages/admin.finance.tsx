import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Banknote, CheckCircle2, ClipboardList, CreditCard, Globe2, RefreshCw, ShieldCheck, Wallet, XCircle } from "lucide-react";
import { AdminRoute } from "../components/ProtectedRoute";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { getAdminFinance, type OutputType } from "../endpoints/admin/finance_GET.schema";
import { postConfirmCodPayment } from "../endpoints/admin/confirm-cod-payment_POST.schema";
import { postReviewRefund } from "../endpoints/admin/refund-review_POST.schema";
import { postSettleRefund } from "../endpoints/admin/refund-settle_POST.schema";
import { postCollectCommission } from "../endpoints/admin/commission-collect_POST.schema";
import { postCancelOrder } from "../endpoints/admin/cancel-order_POST.schema";
import { getAdminRefundRequests } from "../endpoints/admin/refund-requests_GET.schema";
import styles from "./admin-finance.module.css";

function FinanceContent() {
  const { setLanguage, en } = useAppLanguage();
  const [data, setData] = useState<OutputType | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [codRefs, setCodRefs] = useState<Record<string, string>>({});
  const [refundRefs, setRefundRefs] = useState<Record<string, string>>({});
  const [collectionAmounts, setCollectionAmounts] = useState<Record<string, string>>({});
  const [collectionRefs, setCollectionRefs] = useState<Record<string, string>>({});
  const [cancelRefs, setCancelRefs] = useState<Record<string, string>>({});
  const [cancelReasons, setCancelReasons] = useState<Record<string, string>>({});
  const [refundRefreshing, setRefundRefreshing] = useState(false);

  const refresh = async () => {
    setLoading(true); setError("");
    try { setData(await getAdminFinance()); }
    catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load finance data." : "تعذر تحميل بيانات المالية")); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);

  const runAction = async (id: string, action: () => Promise<unknown>, success: string) => {
    setBusyId(id); setError(""); setNotice("");
    try { await action(); setNotice(success); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not complete the financial operation." : "تعذر إتمام العملية المالية")); }
    finally { setBusyId(""); }
  };

  const refreshRefundRequests = async () => {
    setRefundRefreshing(true); setError("");
    try {
      const refundRequests = await getAdminRefundRequests();
      setData((current) => current ? { ...current, refundRequests } : current);
      setNotice(en ? "Refund request list refreshed." : "تم تحديث قائمة طلبات الاسترداد.");
    } catch (e) {
      setError(e instanceof Error ? e.message : (en ? "Could not refresh refund requests." : "تعذر تحديث طلبات الاسترداد"));
    } finally { setRefundRefreshing(false); }
  };

  const statusLabel: Record<string, string> = en
    ? { pending: "Pending review", approved: "Approved — awaiting transfer", rejected: "Rejected", settled: "Settled" }
    : { pending: "بانتظار المراجعة", approved: "معتمد — بانتظار التحويل", rejected: "مرفوض", settled: "تمت التسوية" };
  const typeLabel: Record<string, string> = en
    ? { sale_commission: "Commission due", commission_collection: "Commission collection", refund_credit: "Refund credit" }
    : { sale_commission: "عمولة مستحقة", commission_collection: "تحصيل عمولة", refund_credit: "رصيد دائن بسبب استرداد" };
  const number = (value: number) => value.toLocaleString(en ? "en-US" : "ar-YE");
  const dateTime = (value: Date) => new Date(value).toLocaleString(en ? "en-CA" : "ar-YE");
  const orderStatus = (value: string) => value === "processing" ? (en ? "Processing" : "قيد التجهيز") : value === "confirmed" ? (en ? "Confirmed" : "مؤكد") : (en ? "New" : "جديد");
  const paymentStatus = (value: string) => value === "paid" ? (en ? "Paid" : "مدفوع") : value === "pending" ? (en ? "Pending payment" : "بانتظار الدفع") : value === "failed" ? (en ? "Payment failed" : "فشل الدفع") : (en ? "Unpaid" : "غير مدفوع");

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}><Link to="/admin" className={styles.brand}><ShieldCheck size={18}/> {en ? "Souq Style" : "سوق ستايل"} <small>{en ? "Finance" : "الإدارة المالية"}</small></Link><nav><Link to="/admin">{en ? "Admin dashboard" : "لوحة الإدارة"}</Link><Link to="/admin/reports">{en ? "Reports" : "التقارير"}</Link><Link to="/workspace">{en ? "Workspace" : "مساحة العمل"}</Link><button onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14}/>{en ? "العربية" : "English"}</button></nav></header>
    <section className={styles.intro}><span>FINANCE CONTROL</span><h1>{en ? "Settlements and financial ledger" : "التسويات والسجل المالي"}</h1><p>{en ? "Record cash-on-delivery collections, review refund requests and manually document platform commission collections with auditable references." : "توثيق استلام مبالغ الدفع عند الاستلام، ومراجعة طلبات الاسترداد، وتسجيل تحصيل عمولات المنصة يدويًا بمراجع قابلة للتدقيق"}</p></section>
    <div className={styles.toolbar}><span>{en ? "Financial operations require platform administrator access." : "العمليات المالية تتطلب صلاحية مدير المنصة"}</span><Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw size={15}/> {en ? "Refresh data" : "تحديث البيانات"}</Button></div>
    {error && <div className={styles.error}>{error}</div>}{notice && <div className={styles.notice}><CheckCircle2 size={16}/>{notice}</div>}

    <section className={styles.section}>
      <div className={styles.sectionTitle}><XCircle/><div><h2>{en ? "Cancel orders before shipping" : "إلغاء الطلبات قبل الشحن"}</h2><p>{en ? "Administrators only. Only orders with no shipped line are listed. A paid order cannot be cancelled until a full refund has been completed outside the app and a transfer reference is entered." : "للإدارة فقط. تظهر الطلبات التي لم يبدأ شحن أي جزء منها. لا يمكن اعتماد إلغاء طلب مدفوع قبل تنفيذ رد كامل المبلغ خارج التطبيق وإدخال مرجع التحويل."}</p></div></div>
      {loading && !data ? <div className={styles.empty}>{en ? "Loading cancellable orders…" : "جارٍ تحميل الطلبات القابلة للإلغاء…"}</div> : !data?.cancellableOrders.length ? <div className={styles.empty}>{en ? "There are no orders eligible for pre-shipping cancellation." : "لا توجد طلبات مؤهلة للإلغاء قبل الشحن حاليًا."}</div> : data.cancellableOrders.map((order) => {
        const cancelKey = order.orderId;
        const isPaid = order.paymentStatus === "paid";
        const reason = cancelReasons[cancelKey] ?? (en ? "Administrative cancellation before shipping" : "إلغاء إداري قبل الشحن");
        const reference = cancelRefs[cancelKey] || "";
        return <article className={styles.card} key={cancelKey}>
          <div className={styles.cardBody}>
            <span className={styles.tag}>{orderStatus(order.orderStatus)}</span>
            <h3>{en ? "Order #" : "الطلب #"}{order.orderNumber}</h3>
            <p>{order.buyerName} · {dateTime(order.createdAt)}</p>
            <p>{en ? "Payment method: " : "طريقة الدفع: "}{order.paymentMethod === "online" ? (en ? "Electronic transfer" : "تحويل إلكتروني") : (en ? "Cash on delivery" : "الدفع عند الاستلام")} · {en ? "Payment status: " : "حالة الدفع: "}{paymentStatus(order.paymentStatus)}</p>
            <strong>{number(Number(order.amount))} {order.currency}</strong>
            {isPaid && <small>{en ? "The full amount must be refunded to the customer and verified before confirming cancellation. The operation will be recorded as a refund settlement." : "يجب تنفيذ رد كامل المبلغ للعميل والتحقق منه قبل تأكيد الإلغاء. ستسجل العملية كتسوية مستردة."}</small>}
          </div>
          <div className={styles.actions}>
            <label>{en ? "Administrative cancellation reason" : "سبب الإلغاء الإداري"}<Input value={reason} onChange={(e) => setCancelReasons((v) => ({ ...v, [cancelKey]: e.target.value }))} placeholder={en ? "Enter a reason for cancellation" : "اكتب سبب الإلغاء"}/></label>
            {isPaid && <label>{en ? "Customer refund transfer reference (required)" : "مرجع تحويل رد المبلغ للعميل (إلزامي)"}<Input value={reference} onChange={(e) => setCancelRefs((v) => ({ ...v, [cancelKey]: e.target.value }))} placeholder={en ? "Transfer or receipt reference" : "مرجع التحويل أو الإيصال"}/></label>}
            <Button size="sm" variant="outline" disabled={busyId === cancelKey || reason.trim().length < 5 || (isPaid && reference.trim().length < 3)} onClick={() => runAction(cancelKey, () => postCancelOrder({ orderId: order.orderId, reason: reason.trim(), settlementReference: reference.trim() }), isPaid ? (en ? "Order cancelled, full refund recorded, and any applicable commission reversed." : "تم إلغاء الطلب وتسجيل رد كامل المبلغ وعكس العمولة عند وجودها.") : (en ? "Order cancelled before shipping; inventory and payment status updated." : "تم إلغاء الطلب قبل الشحن وتحديث المخزون وحالة الدفع."))}>{en ? "Confirm order cancellation" : "تأكيد إلغاء الطلب"}</Button>
          </div>
        </article>;
      })}
      <p className={styles.disclaimer}>{en ? "Do not use this action for orders with any shipped line or for delivered orders. A paid order can only be cancelled after the refund has actually been completed and its reference verified; the app does not transfer bank funds automatically." : "لا تستخدم هذا الإجراء للطلبات التي بدأ شحن أي جزء منها أو التي تم تسليمها. الطلب المدفوع لا يُلغى إلا بعد تنفيذ رد المبلغ فعليًا والتحقق من مرجعه؛ لا ينفذ التطبيق تحويلًا بنكيًا تلقائيًا."}</p>
    </section>

    <section className={styles.section}>
      <div className={styles.sectionTitle}><Banknote/><div><h2>{en ? "Confirm cash-on-delivery collection" : "تأكيد تحصيل الدفع عند الاستلام"}</h2><p>{en ? "Delivered orders appear here. Enter the cash receipt or settlement reference before confirming payment." : "تظهر هنا الطلبات التي سُلّمت كل أجزائها. أدخل مرجع إيصال النقد أو مستند التسوية قبل اعتماد الدفع."}</p></div></div>
      {loading && !data ? <div className={styles.empty}>{en ? "Loading payments…" : "جارٍ تحميل الدفعات…"}</div> : !data?.pendingCodPayments.length ? <div className={styles.empty}>{en ? "No fully delivered cash payments are awaiting confirmation." : "لا توجد دفعات نقدية مكتملة التسليم بانتظار التوثيق."}</div> : data.pendingCodPayments.map((payment) => <article className={styles.card} key={payment.paymentId}>
        <div className={styles.cardBody}><span className={styles.tag}>{en ? "Fully delivered order" : "طلب مستلم بالكامل"}</span><h3>{en ? "Order #" : "الطلب #"}{payment.orderNumber}</h3><p>{payment.buyerName} · {dateTime(payment.createdAt)}</p><strong>{number(Number(payment.amount))} {payment.currency}</strong></div>
        <div className={styles.actions}><label>{en ? "Cash receipt / settlement reference" : "مرجع إيصال الاستلام / التسوية"}<Input value={codRefs[payment.paymentId] || ""} onChange={(e) => setCodRefs((v) => ({ ...v, [payment.paymentId]: e.target.value }))} placeholder={en ? "Receipt number or verified reference" : "رقم إيصال أو مرجع موثق"}/></label><Button size="sm" disabled={(codRefs[payment.paymentId] || "").trim().length < 3 || busyId === payment.paymentId} onClick={() => runAction(payment.paymentId, () => postConfirmCodPayment({ paymentId: payment.paymentId, settlementReference: codRefs[payment.paymentId].trim() }), en ? "Payment confirmed. Commission ledger updated if applicable." : "تم تأكيد الدفع وتحديث سجل العمولة إن انطبقت شروطها.")}>{en ? "Confirm receipt" : "تأكيد استلام المبلغ"}</Button></div>
      </article>)}
    </section>

    <section className={styles.section}>
      <div className={styles.sectionTitle}><ClipboardList/><div><h2>{en ? "Refund requests" : "طلبات الاسترداد"}</h2><p>{en ? "Approval alone does not return money. After making the transfer outside the app, enter its reference here to settle the refund." : "الموافقة وحدها لا تعني رد المال. بعد تنفيذ التحويل خارج التطبيق، سجّل مرجع التحويل هنا لإتمام التسوية."}</p><Button size="sm" variant="outline" onClick={refreshRefundRequests} disabled={refundRefreshing}>{refundRefreshing ? (en ? "Refreshing…" : "جارٍ التحديث…") : (en ? "Refresh refund requests" : "تحديث طلبات الاسترداد")}</Button></div></div>
      {loading && !data ? <div className={styles.empty}>{en ? "Loading refund requests…" : "جارٍ تحميل طلبات الاسترداد…"}</div> : !data?.refundRequests.length ? <div className={styles.empty}>{en ? "No refund requests have been registered." : "لا توجد طلبات استرداد مسجلة."}</div> : data.refundRequests.map((refund) => <article className={styles.card} key={refund.refundRequestId}>
        <div className={styles.cardBody}><span className={refund.status === "settled" ? styles.doneTag : styles.tag}>{statusLabel[refund.status] || refund.status}</span><h3>{en ? "Order #" : "الطلب #"}{refund.orderNumber}</h3><p>{refund.buyerName} · {dateTime(refund.createdAt)}</p><strong>{number(Number(refund.amount))} {refund.currency}</strong><p className={styles.reason}>{en ? "Customer reason: " : "سبب العميل: "}{refund.reason}</p>{refund.decisionNote && <small>{en ? "Decision note: " : "ملاحظة القرار: "}{refund.decisionNote}</small>}{refund.settlementReference && <small>{en ? "Settlement reference: " : "مرجع التسوية: "}{refund.settlementReference}</small>}</div>
        {refund.status === "pending" && <div className={styles.actions}><Button size="sm" disabled={busyId === refund.refundRequestId} onClick={() => runAction(refund.refundRequestId, () => postReviewRefund({ refundRequestId: refund.refundRequestId, decision: "approve", decisionNote: "" }), en ? "Refund provisionally approved; record the actual transfer to complete it." : "تم اعتماد طلب الاسترداد مبدئيًا؛ يلزم تسجيل التحويل الفعلي لإتمامه.")}>{en ? "Approve request" : "اعتماد الطلب"}</Button><Button size="sm" variant="outline" disabled={busyId === refund.refundRequestId} onClick={() => runAction(refund.refundRequestId, () => postReviewRefund({ refundRequestId: refund.refundRequestId, decision: "reject", decisionNote: en ? "Please contact administration for more details." : "يرجى التواصل مع الإدارة لمزيد من التفاصيل." }), en ? "Refund request rejected." : "تم رفض طلب الاسترداد.")}>{en ? "Reject" : "رفض"}</Button></div>}
        {refund.status === "approved" && <div className={styles.actions}><label>{en ? "Manual customer refund transfer reference" : "مرجع التحويل اليدوي للعميل"}<Input value={refundRefs[refund.refundRequestId] || ""} onChange={(e) => setRefundRefs((v) => ({ ...v, [refund.refundRequestId]: e.target.value }))} placeholder={en ? "Transfer or receipt reference" : "مرجع التحويل أو الإيصال"}/></label><Button size="sm" disabled={(refundRefs[refund.refundRequestId] || "").trim().length < 3 || busyId === refund.refundRequestId} onClick={() => runAction(refund.refundRequestId, () => postSettleRefund({ refundRequestId: refund.refundRequestId, settlementReference: refundRefs[refund.refundRequestId].trim() }), en ? "Settlement recorded. Order status and financial ledger updated." : "تم تسجيل التسوية وتحديث حالة الطلب والسجل المالي.")}>{en ? "Record completed refund" : "تسجيل إتمام الاسترداد"}</Button></div>}
      </article>)}
      <p className={styles.disclaimer}>{en ? "This workflow does not transfer money to a wallet or bank automatically. Complete the transfer outside the app and verify it before entering its reference. Returned goods from delivered orders are not added to inventory automatically; inspect the items and record a separate stock movement." : "لا يضيف هذا المسار استردادًا آليًا إلى المحفظة أو البنك. يجب تنفيذ التحويل فعليًا خارج التطبيق والتحقق منه قبل إدخال مرجعه. لا يعاد المخزون تلقائيًا عند استرداد طلب مُسلّم؛ يلزم فحص البضاعة المرتجعة وإجراء حركة مخزون مستقلة."}</p>
    </section>

    <section className={styles.section}>
      <div className={styles.sectionTitle}><Wallet/><div><h2>{en ? "Collect platform commissions" : "تحصيل عمولات المنصة"}</h2><p>{en ? "Net balance for each store and currency. Commission becomes due after the trial month; collections and credit settlements are recorded as separate entries." : "الرصيد الصافي لكل متجر وعملة؛ العمولة المستحقة بعد الشهر التجريبي، والتحصيل والتسويات الدائنة تظهر كحركات مستقلة."}</p></div></div>
      {loading && !data ? <div className={styles.empty}>{en ? "Loading balances…" : "جارٍ تحميل الأرصدة…"}</div> : !data?.storeBalances.length ? <div className={styles.empty}>{en ? "There are no commission or credit balances recorded." : "لا توجد أرصدة عمولة أو أرصدة دائنة مسجلة حاليًا."}</div> : data.storeBalances.map((balance) => <article className={styles.card} key={`${balance.storeId}:${balance.currency}`}>
        <div className={styles.cardBody}><h3>{balance.storeName}</h3><p>{balance.currency} · {balance.balance > 0 ? (en ? "Commission due to platform" : "رصيد عمولة مستحق للمنصة") : (en ? "Credit balance owed to store" : "رصيد دائن للتاجر")}</p><strong className={balance.balance < 0 ? styles.credit : ""}>{Math.abs(balance.balance).toLocaleString(en ? "en-US" : "ar-YE", { maximumFractionDigits: 2 })} {balance.currency}</strong></div>
        {balance.balance > 0 && <div className={styles.actions}><label>{en ? "Collection amount" : "مبلغ التحصيل"}<input type="number" min="0.01" max={balance.balance} step="0.01" value={collectionAmounts[balance.storeId + balance.currency] ?? balance.balance.toFixed(2)} onChange={(e) => setCollectionAmounts((v) => ({ ...v, [balance.storeId + balance.currency]: e.target.value }))}/></label><label>{en ? "Receipt / voucher reference" : "مرجع الإيصال / السند"}<input value={collectionRefs[balance.storeId + balance.currency] || ""} onChange={(e) => setCollectionRefs((v) => ({ ...v, [balance.storeId + balance.currency]: e.target.value }))} placeholder={en ? "Unique reference for this store" : "مرجع لا يتكرر لهذا المتجر"}/></label><Button size="sm" disabled={busyId === balance.storeId + balance.currency || !(Number(collectionAmounts[balance.storeId + balance.currency] ?? balance.balance) > 0) || (collectionRefs[balance.storeId + balance.currency] || "").trim().length < 3} onClick={() => runAction(balance.storeId + balance.currency, () => postCollectCommission({ storeId: balance.storeId, currency: balance.currency, amount: collectionAmounts[balance.storeId + balance.currency] ?? balance.balance.toFixed(2), externalReference: collectionRefs[balance.storeId + balance.currency].trim() }), en ? "Commission collection recorded with the supplied reference." : "تم تسجيل تحصيل العمولة بالمرجع المدخل.")}>{en ? "Record collection" : "تسجيل التحصيل"}</Button></div>}
      </article>)}
    </section>

    <section className={styles.section}>
      <div className={styles.sectionTitle}><CreditCard/><div><h2>{en ? "Recent financial movements" : "آخر الحركات المالية"}</h2><p>{en ? "This ledger is read-only here. Corrections must be recorded as a reversing entry linked to the original transaction." : "سجل غير قابل للتعديل من هذه الشاشة؛ التصحيحات تُسجل كحركة عكسية مرتبطة بالعملية الأصلية."}</p></div></div>
      {!data?.recentLedger.length ? <div className={styles.empty}>{en ? "No financial movements yet." : "لا توجد حركات مالية بعد."}</div> : <div className={styles.ledger}>{data.recentLedger.map((entry) => <article key={entry.id}><div><b>{entry.storeName}</b><small>{typeLabel[entry.entryType] || entry.entryType} · {dateTime(entry.createdAt)}</small><small>{entry.externalReference || entry.note || "—"}</small></div><strong className={Number(entry.amount) < 0 ? styles.credit : ""}>{Number(entry.amount).toLocaleString(en ? "en-US" : "ar-YE", { maximumFractionDigits: 2 })} {entry.currency}</strong></article>)}</div>}
    </section>
    <footer className={styles.footer}>SOUQ STYLE · FINANCE LEDGER</footer>
  </main>;
}

export default function AdminFinancePage() { return <AdminRoute><FinanceContent/></AdminRoute>; }
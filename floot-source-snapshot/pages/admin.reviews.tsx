import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Globe2, RefreshCw, ShieldCheck, Star } from "lucide-react";
import { AdminRoute } from "../components/ProtectedRoute";
import { Button } from "../components/Button";
import { useAppLanguage } from "../helpers/useAppLanguage";
import { getReviewReports, type ReportedReview } from "../endpoints/admin/review-reports_GET.schema";
import { postModerateReview } from "../endpoints/admin/moderate-review_POST.schema";
import styles from "./admin.reviews.module.css";

const reasonText: Record<string, [string, string]> = {
  spam: ["إعلان أو محتوى مزعج", "Spam or advertising"],
  offensive: ["محتوى مسيء", "Offensive content"],
  irrelevant: ["لا علاقة له بالمنتج", "Not about this product"],
  fake: ["تقييم مزيّف", "Fake review"],
  other: ["سبب آخر", "Something else"],
};

function ReviewModeration() {
  const { setLanguage, en } = useAppLanguage();
  const [items, setItems] = useState<ReportedReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = async () => {
    setLoading(true); setError("");
    try { setItems((await getReviewReports()).items); }
    catch (e) { setError(e instanceof Error ? e.message : (en ? "Could not load reports." : "تعذر تحميل البلاغات.")); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);

  const moderate = async (reviewId: string, action: "hide" | "restore" | "dismiss") => {
    setBusyId(reviewId); setError(""); setNotice("");
    try {
      await postModerateReview({ reviewId, action });
      setNotice(action === "hide" ? (en ? "Review hidden and the author was notified." : "تم إخفاء التقييم وإشعار صاحبه.") : action === "restore" ? (en ? "Review published again." : "تمت إعادة نشر التقييم.") : (en ? "Reports dismissed." : "تم إغلاق البلاغات."));
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : (en ? "Action failed." : "تعذر تنفيذ الإجراء.")); }
    finally { setBusyId(""); }
  };

  const date = (value: Date) => new Date(value).toLocaleString(en ? "en-GB" : "ar-YE", { dateStyle: "medium", timeStyle: "short" });

  return <main className={styles.page} dir={en ? "ltr" : "rtl"}>
    <header className={styles.header}>
      <Link to="/admin" className={styles.brand}><ShieldCheck size={18} /> {en ? "Souq Style" : "سوق ستايل"} <small>{en ? "Review moderation" : "مراجعة التقييمات"}</small></Link>
      <nav className={styles.nav}><Link to="/admin">{en ? "Admin dashboard" : "لوحة الإدارة"}</Link><Button size="sm" variant="outline" onClick={() => setLanguage(en ? "ar" : "en")}><Globe2 size={14} />{en ? "العربية" : "English"}</Button></nav>
    </header>
    <section className={styles.intro}><h1>{en ? "Reported reviews" : "التقييمات المُبلَّغ عنها"}</h1><p>{en ? "Reviews with three or more open reports are hidden automatically until you decide. Hide a review to remove it for good, or restore it if the reports were unfair." : "تُخفى تلقائيًا أي مراجعة تتلقى ثلاثة بلاغات مفتوحة حتى تقرر الإدارة. أخفِ التقييم نهائيًا، أو أعده إذا كانت البلاغات غير عادلة."}</p></section>
    {error && <div className={styles.error} role="alert">{error}</div>}
    {notice && <div className={styles.notice}><CheckCircle2 size={16} />{notice}</div>}
    <div className={styles.toolbar}><span>{en ? `${items.length} reviews waiting` : `${items.length} تقييم بانتظار المراجعة`}</span><Button size="sm" variant="outline" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} />{en ? "Refresh" : "تحديث"}</Button></div>
    {loading ? <div className={styles.empty}>{en ? "Loading reports…" : "جارٍ تحميل البلاغات…"}</div> : items.length === 0 ? <div className={styles.empty}>{en ? "No open reports. Nothing to review." : "لا توجد بلاغات مفتوحة حاليًا."}</div> : <div className={styles.list}>
      {items.map(({ review, reports }) => <article className={styles.card} key={review.id}>
        <div className={styles.cardHead}>
          <span className={styles.product}>{en ? review.productTitleEn : review.productTitleAr}</span>
          <span className={styles.stars} aria-label={`${review.rating}/5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} fill={n <= review.rating ? "currentColor" : "none"} />)}</span>
          <span className={`${styles.badge} ${review.status === "hidden" ? styles.badgeHidden : ""}`}>{review.status === "hidden" ? (en ? "Hidden" : "مخفي") : (en ? "Published" : "منشور")}</span>
        </div>
        <div className={styles.meta}>{review.authorName} · {date(review.createdAt)}</div>
        {review.comment ? <p className={styles.comment}>{review.comment}</p> : <p className={styles.meta}>{en ? "No written comment." : "بدون تعليق مكتوب."}</p>}
        {review.photos.length > 0 && <div className={styles.photos}>{review.photos.map((photo) => <a key={photo.filename} href={photo.url} target="_blank" rel="noreferrer"><img src={`${photo.url}?w=128`} alt={en ? "Review photo" : "صورة التقييم"} loading="lazy" /></a>)}</div>}
        <ul className={styles.reports}>{reports.map((report) => <li key={report.id}><b>{reasonText[report.reason]?.[en ? 1 : 0] ?? report.reason}</b>{report.details ? `${report.details} · ` : ""}<span className={styles.meta}>{report.reporterName} · {date(report.createdAt)}</span></li>)}</ul>
        <div className={styles.actions}>
          {review.status === "hidden"
            ? <Button size="sm" disabled={busyId === review.id} onClick={() => void moderate(review.id, "restore")}>{en ? "Restore review" : "إعادة نشر التقييم"}</Button>
            : <Button size="sm" variant="destructive" disabled={busyId === review.id} onClick={() => void moderate(review.id, "hide")}>{en ? "Hide review" : "إخفاء التقييم"}</Button>}
          {review.status !== "hidden" && <Button size="sm" variant="outline" disabled={busyId === review.id} onClick={() => void moderate(review.id, "dismiss")}>{en ? "Dismiss reports" : "تجاهل البلاغات"}</Button>}
        </div>
      </article>)}
    </div>}
    <footer className={styles.footer}>SOUQ STYLE · REVIEW MODERATION</footer>
  </main>;
}

export default function AdminReviewsPage() { return <AdminRoute><ReviewModeration /></AdminRoute>; }

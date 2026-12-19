import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { uploadFile } from "@floot/upload";
import { BadgeCheck, Camera, EyeOff, Flag, Star, X } from "lucide-react";
import { Button } from "./Button";
import { Textarea } from "./Textarea";
import { Skeleton } from "./Skeleton";
import { getProductReviews } from "../endpoints/marketplace/reviews_GET.schema";
import { postSubmitReview } from "../endpoints/reviews/submit_POST.schema";
import { postReviewPhotoUploadUrl } from "../endpoints/reviews/photo-upload-url_POST.schema";
import { postReportReview, reportReasons } from "../endpoints/reviews/report_POST.schema";
import type { ReviewPhoto } from "../helpers/parseReviewPhotos";
import { toast } from "../helpers/toast";
import styles from "./ProductReviews.module.css";

interface ProductReviewsProps {
  productId: string;
  en: boolean;
  signedIn: boolean;
  onChanged?: () => void;
  className?: string;
}

const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type AllowedType = (typeof ALLOWED_TYPES)[number];

const reasonLabels: Record<(typeof reportReasons)[number], [string, string]> = {
  spam: ["إعلان أو محتوى مزعج", "Spam or advertising"],
  offensive: ["محتوى مسيء", "Offensive content"],
  irrelevant: ["لا علاقة له بالمنتج", "Not about this product"],
  fake: ["تقييم مزيّف", "Fake review"],
  other: ["سبب آخر", "Something else"],
};

export function ProductReviews({ productId, en, signedIn, onChanged, className }: ProductReviewsProps) {
  const queryClient = useQueryClient();
  const { data, isFetching, error } = useQuery({
    queryKey: ["product-reviews", productId],
    queryFn: () => getProductReviews(productId),
    placeholderData: (previous) => previous,
  });
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [photos, setPhotos] = useState<ReviewPhoto[]>([]);
  const [uploading, setUploading] = useState(0);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<(typeof reportReasons)[number]>("offensive");
  const [reportDetails, setReportDetails] = useState("");
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const myReviewId = data?.myReview?.id;
  useEffect(() => {
    setRating(data?.myReview?.rating ?? 0);
    setComment(data?.myReview?.comment ?? "");
    setPhotos(data?.myReview?.photos ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myReviewId, productId]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setLightbox(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);

  const { mutate: submit, isPending } = useMutation({
    mutationFn: () => postSubmitReview({ productId, rating, comment, photos: photos.map((photo) => photo.filename) }),
    onSuccess: (result) => {
      toast.success(result.updated ? (en ? "Your review was updated." : "تم تحديث تقييمك.") : (en ? "Thanks for your review!" : "شكرًا لتقييمك!"));
      queryClient.invalidateQueries({ queryKey: ["product-reviews", productId] });
      onChanged?.();
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  });

  const { mutate: report, isPending: reporting } = useMutation({
    mutationFn: (reviewId: string) => postReportReview({ reviewId, reason: reportReason, details: reportDetails }),
    onSuccess: (result, reviewId) => {
      toast.success(en ? "Thanks, we will look into this report." : "شكرًا لك، سنراجع هذا البلاغ.");
      setReportedIds((current) => [...current, reviewId]);
      setReportingId(null);
      setReportDetails("");
      if (result.hidden) queryClient.invalidateQueries({ queryKey: ["product-reviews", productId] });
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  });

  const addPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) toast.error(en ? `You can attach up to ${MAX_PHOTOS} photos.` : `يمكنك إرفاق ${MAX_PHOTOS} صور كحد أقصى.`);
    const chosen = Array.from(files).slice(0, Math.max(0, room));
    setUploading((count) => count + chosen.length);
    await Promise.all(chosen.map(async (file) => {
      try {
        if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) throw new Error(en ? "Use JPG, PNG or WebP images." : "استخدم صور JPG أو PNG أو WebP.");
        if (file.size > MAX_PHOTO_BYTES) throw new Error(en ? "Each photo must be under 5 MB." : "يجب ألا يتجاوز حجم الصورة 5 ميجابايت.");
        const { target } = await uploadFile(file, {
          start: async (info) => {
            const result = await postReviewPhotoUploadUrl({ productId, contentType: info.type as AllowedType, sizeBytes: info.size });
            if (!result.ok) throw new Error(result.error.message);
            return result;
          },
        });
        setPhotos((current) => [...current, { filename: target.storageFilename, url: target.url }]);
      } catch (uploadError) {
        toast.error(uploadError instanceof Error ? uploadError.message : (en ? "Photo upload failed." : "فشل رفع الصورة."));
      } finally {
        setUploading((count) => count - 1);
      }
    }));
    if (fileInput.current) fileInput.current.value = "";
  };

  const formatDate = (value: Date) => new Intl.DateTimeFormat(en ? "en-US" : "ar-YE", { dateStyle: "medium" }).format(new Date(value));
  const summary = data?.summary;
  const myHidden = Boolean(data?.myReview?.hidden);

  return (
    <section className={`${styles.reviews} ${className ?? ""}`} aria-label={en ? "Customer reviews" : "تقييمات العملاء"}>
      <h4 className={styles.title}>{en ? "Customer reviews" : "تقييمات العملاء"}</h4>

      {!data && isFetching && <div className={styles.loading}><Skeleton style={{ height: 54 }} /><Skeleton style={{ height: 54 }} /></div>}
      {error && !data && <p className={styles.muted}>{en ? "Reviews could not be loaded." : "تعذر تحميل التقييمات."}</p>}

      {summary && summary.count > 0 && <div className={styles.summary}>
        <div className={styles.average}><b>{summary.average.toFixed(1)}</b><span>{en ? `${summary.count} reviews` : `${summary.count} تقييم`}</span></div>
        <div className={styles.bars}>
          {([5, 4, 3, 2, 1] as const).map((star) => <div className={styles.barRow} key={star}>
            <span>{star}<Star size={11} fill="currentColor" /></span>
            <div className={styles.barTrack}><i style={{ width: `${(summary.distribution[String(star) as "1"] / summary.count) * 100}%` }} /></div>
            <small>{summary.distribution[String(star) as "1"]}</small>
          </div>)}
        </div>
      </div>}

      {summary && summary.count === 0 && <p className={styles.muted}>{en ? "No reviews yet. Be the first after your order arrives." : "لا توجد تقييمات بعد. كن أول من يقيّم بعد استلام طلبك."}</p>}

      {data?.reviews.length ? <ul className={styles.list}>
        {data.reviews.map((review) => <li key={review.id} className={`${styles.item} ${review.hidden ? styles.itemHidden : ""}`}>
          <div className={styles.itemHead}>
            <span className={styles.stars} aria-label={`${review.rating}/5`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={13} fill={n <= review.rating ? "currentColor" : "none"} />)}</span>
            <b>{review.authorName}{review.isMine ? (en ? " (you)" : " (أنت)") : ""}</b>
            {review.verified && <span className={styles.verified}><BadgeCheck size={13} />{en ? "Verified purchase" : "مشتري موثّق"}</span>}
            {review.hidden && <span className={styles.hiddenBadge}><EyeOff size={13} />{en ? "Hidden by moderators" : "مخفي من الإدارة"}</span>}
            <time>{formatDate(review.createdAt)}</time>
          </div>
          {review.comment && <p>{review.comment}</p>}
          {review.photos.length > 0 && <div className={styles.photoRow}>
            {review.photos.map((photo) => <button type="button" key={photo.filename} className={styles.thumb} onClick={() => setLightbox(photo.url)} aria-label={en ? "Open customer photo" : "فتح صورة العميل"}>
              <img src={`${photo.url}?w=320`} alt={en ? "Customer photo" : "صورة من العميل"} loading="lazy" />
            </button>)}
          </div>}
          {signedIn && !review.isMine && <div className={styles.reportRow}>
            {reportedIds.includes(review.id)
              ? <small className={styles.muted}>{en ? "Report sent. Thank you." : "تم إرسال البلاغ، شكرًا لك."}</small>
              : reportingId === review.id
                ? <div className={styles.reportForm}>
                    <label>{en ? "Why are you reporting this review?" : "ما سبب الإبلاغ عن هذا التقييم؟"}
                      <select value={reportReason} onChange={(event) => setReportReason(event.target.value as (typeof reportReasons)[number])}>
                        {reportReasons.map((reason) => <option key={reason} value={reason}>{reasonLabels[reason][en ? 1 : 0]}</option>)}
                      </select>
                    </label>
                    <Textarea rows={2} maxLength={500} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} placeholder={en ? "Details (optional)" : "تفاصيل إضافية (اختياري)"} />
                    <div className={styles.reportActions}>
                      <Button size="sm" disabled={reporting} onClick={() => report(review.id)}>{reporting ? (en ? "Sending…" : "جارٍ الإرسال…") : (en ? "Send report" : "إرسال البلاغ")}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setReportingId(null)}>{en ? "Cancel" : "إلغاء"}</Button>
                    </div>
                  </div>
                : <button type="button" className={styles.reportLink} onClick={() => { setReportingId(review.id); setReportDetails(""); }}><Flag size={12} />{en ? "Report" : "إبلاغ"}</button>}
          </div>}
        </li>)}
      </ul> : null}

      <div className={styles.formBox}>
        {!signedIn && <p className={styles.muted}>{en ? "Sign in to review products you have received." : "سجّل الدخول لتقييم المنتجات التي استلمتها."} <a href="/login">{en ? "Sign in" : "تسجيل الدخول"}</a></p>}
        {signedIn && data && !data.canReview && <p className={styles.muted}>{en ? "You can review this product after an order containing it is delivered." : "يمكنك تقييم هذا المنتج بعد توصيل طلب يحتوي عليه."}</p>}
        {signedIn && data?.canReview && myHidden && <p className={styles.muted}>{en ? "Your review was hidden by the moderators, so it can no longer be edited." : "تم إخفاء تقييمك من قبل الإدارة، ولا يمكن تعديله."}</p>}
        {signedIn && data?.canReview && !myHidden && <>
          <b>{data.myReview ? (en ? "Update your review" : "تعديل تقييمك") : (en ? "Rate this product" : "قيّم هذا المنتج")}</b>
          <div className={styles.picker} role="radiogroup" aria-label={en ? "Rating" : "التقييم"}>
            {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n}`} className={n <= rating ? styles.pickOn : ""} onClick={() => setRating(n)}><Star size={22} fill={n <= rating ? "currentColor" : "none"} /></button>)}
          </div>
          <Textarea value={comment} maxLength={1000} rows={3} onChange={(event) => setComment(event.target.value)} placeholder={en ? "Share your experience: fit, quality, delivery…" : "شاركنا تجربتك: المقاس، الجودة، التوصيل…"} />

          <div className={styles.photoEditor}>
            {photos.map((photo) => <div className={styles.photoPreview} key={photo.filename}>
              <img src={`${photo.url}?w=128`} alt={en ? "Your photo" : "صورتك"} />
              <button type="button" aria-label={en ? "Remove photo" : "حذف الصورة"} onClick={() => setPhotos((current) => current.filter((item) => item.filename !== photo.filename))}><X size={12} /></button>
            </div>)}
            {Array.from({ length: uploading }).map((_, index) => <Skeleton key={`up-${index}`} style={{ width: 64, height: 64, borderRadius: "var(--radius-md)" }} />)}
            {photos.length + uploading < MAX_PHOTOS && <button type="button" className={styles.addPhoto} onClick={() => fileInput.current?.click()}><Camera size={18} /><span>{en ? "Add photos" : "أضف صورًا"}</span></button>}
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(event) => void addPhotos(event.target.files)} />
          </div>
          <small className={styles.muted}>{en ? `Up to ${MAX_PHOTOS} photos, 5 MB each. Photos are visible to everyone.` : `حتى ${MAX_PHOTOS} صور، 5 ميجابايت للصورة. الصور تظهر للجميع.`}</small>

          <Button size="sm" disabled={rating < 1 || isPending || uploading > 0} onClick={() => submit()}>{isPending ? (en ? "Saving…" : "جارٍ الحفظ…") : (data.myReview ? (en ? "Update review" : "تحديث التقييم") : (en ? "Submit review" : "إرسال التقييم"))}</Button>
        </>}
      </div>

      {lightbox && <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={en ? "Customer photo" : "صورة العميل"} onClick={() => setLightbox(null)}>
        <button type="button" className={styles.lightboxClose} aria-label={en ? "Close" : "إغلاق"} onClick={() => setLightbox(null)}><X size={20} /></button>
        <img src={`${lightbox}?w=1200`} alt={en ? "Customer photo" : "صورة من العميل"} onClick={(event) => event.stopPropagation()} />
      </div>}
    </section>
  );
}

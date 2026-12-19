import superjson from "superjson";
import type { ReviewPhoto } from "../../helpers/parseReviewPhotos";

export type ReportedReview = {
  review: {
    id: string; rating: number; comment: string | null; photos: ReviewPhoto[]; status: string; hiddenReason: string | null;
    createdAt: Date; authorName: string; productId: string; productTitleAr: string; productTitleEn: string;
  };
  reports: Array<{ id: string; reason: string; details: string | null; reporterName: string; createdAt: Date }>;
};
export type OutputType = { items: ReportedReview[] };

export const getReviewReports = async (init?: RequestInit): Promise<OutputType> => {
  const response = await fetch("/_api/admin/review-reports", { method: "GET", credentials: "include", ...init });
  const text = await response.text();
  if (!response.ok) throw new Error(superjson.parse<{ error?: string }>(text).error || "Could not load review reports");
  return superjson.parse<OutputType>(text);
};

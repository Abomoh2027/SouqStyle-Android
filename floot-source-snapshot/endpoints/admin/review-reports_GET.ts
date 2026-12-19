import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { isPlatformAdmin } from "../../helpers/isPlatformAdmin";
import { parseReviewPhotos } from "../../helpers/parseReviewPhotos";
import type { OutputType } from "./review-reports_GET.schema";
import superjson from "superjson";

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    if (!isPlatformAdmin(user)) return new Response(superjson.stringify({ error: "Admin access required" }), { status: 403 });

    const reports = await db
      .selectFrom("reviewReports")
      .innerJoin("users", "users.id", "reviewReports.reporterId")
      .select(["reviewReports.id", "reviewReports.reviewId", "reviewReports.reason", "reviewReports.details", "reviewReports.createdAt", "users.displayName as reporterName"])
      .where("reviewReports.status", "=", "open")
      .orderBy("reviewReports.createdAt", "desc")
      .limit(300)
      .execute();
    const reviewIds = [...new Set(reports.map((report) => report.reviewId))];
    const reviews = reviewIds.length
      ? await db
          .selectFrom("reviews")
          .innerJoin("users", "users.id", "reviews.buyerId")
          .innerJoin("products", "products.id", "reviews.productId")
          .select(["reviews.id", "reviews.rating", "reviews.comment", "reviews.photos", "reviews.status", "reviews.hiddenReason", "reviews.createdAt", "reviews.productId", "users.displayName as authorName", "products.titleAr as productTitleAr", "products.titleEn as productTitleEn"])
          .where("reviews.id", "in", reviewIds)
          .execute()
      : [];

    const items: OutputType["items"] = reviews
      .map((review) => ({
        review: { ...review, photos: parseReviewPhotos(review.photos) },
        reports: reports.filter((report) => report.reviewId === review.id).map(({ reviewId: _reviewId, ...report }) => report),
      }))
      .sort((a, b) => b.reports.length - a.reports.length);
    return new Response(superjson.stringify({ items } satisfies OutputType));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return new Response(superjson.stringify({ error: "Not authenticated" }), { status: 401 });
    console.error("Admin review reports error:", error);
    return new Response(superjson.stringify({ error: "Unable to load review reports" }), { status: 400 });
  }
}

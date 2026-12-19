import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { findReviewableOrderItem } from "../../helpers/findReviewableOrderItem";
import { maskReviewerName } from "../../helpers/maskReviewerName";
import { parseReviewPhotos } from "../../helpers/parseReviewPhotos";
import { schema, OutputType } from "./reviews_GET.schema";
import superjson from "superjson";

export async function handle(request: Request) {
  try {
    const url = new URL(request.url);
    const { productId } = schema.parse({ productId: url.searchParams.get("productId") });

    // Reading reviews is public; the session only adds "can I review?" and "which one is mine?".
    let userId: number | null = null;
    try {
      const { user } = await getServerUserSession(request);
      userId = user.id;
    } catch {
      userId = null;
    }

    const [rows, distributionRows, eligible] = await Promise.all([
      db
        .selectFrom("reviews")
        .innerJoin("users", "users.id", "reviews.buyerId")
        .select(["reviews.id", "reviews.rating", "reviews.comment", "reviews.createdAt", "reviews.orderItemId", "reviews.buyerId", "reviews.photos", "reviews.status", "users.displayName"])
        .where("reviews.productId", "=", productId)
        .where((eb) => (userId ? eb.or([eb("reviews.status", "=", "published"), eb("reviews.buyerId", "=", userId)]) : eb("reviews.status", "=", "published")))
        .orderBy("reviews.createdAt", "desc")
        .limit(50)
        .execute(),
      db
        .selectFrom("reviews")
        .select((eb) => ["rating", eb.fn.count<string>("id").as("total")])
        .where("productId", "=", productId)
        .where("status", "=", "published")
        .groupBy("rating")
        .execute(),
      userId ? findReviewableOrderItem(userId, productId) : Promise.resolve(undefined),
    ]);

    const distribution: OutputType["summary"]["distribution"] = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
    let count = 0;
    let weighted = 0;
    for (const row of distributionRows) {
      const total = Number(row.total);
      distribution[String(row.rating) as keyof typeof distribution] = total;
      count += total;
      weighted += total * row.rating;
    }

    const mine = userId ? rows.find((row) => row.buyerId === userId) : undefined;
    const output: OutputType = {
      summary: { average: count ? Math.round((weighted / count) * 10) / 10 : 0, count, distribution },
      reviews: rows.map((row) => ({
        id: row.id,
        rating: row.rating,
        comment: row.comment,
        authorName: maskReviewerName(row.displayName),
        verified: row.orderItemId !== null,
        createdAt: row.createdAt,
        isMine: row.buyerId === userId,
        photos: parseReviewPhotos(row.photos),
        hidden: row.status === "hidden",
      })),
      canReview: Boolean(eligible),
      myReview: mine ? { id: mine.id, rating: mine.rating, comment: mine.comment, photos: parseReviewPhotos(mine.photos), hidden: mine.status === "hidden" } : null,
    };
    return new Response(superjson.stringify(output), { headers: { "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Product reviews error:", error);
    return new Response(superjson.stringify({ error: "تعذر تحميل التقييمات حاليًا" }), { status: 400 });
  }
}

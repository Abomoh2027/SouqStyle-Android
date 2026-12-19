import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { isPlatformAdmin } from "../../helpers/isPlatformAdmin";
import { schema, OutputType } from "./moderate-review_POST.schema";
import superjson from "superjson";

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    if (!isPlatformAdmin(user)) return new Response(superjson.stringify({ error: "Admin access required" }), { status: 403 });
    const input = schema.parse(superjson.parse(await request.text()));

    const result = await db.transaction().execute(async (trx) => {
      const review = await trx.selectFrom("reviews").select(["id", "buyerId", "status"]).where("id", "=", input.reviewId).forUpdate().executeTakeFirst();
      if (!review) throw new Error("التقييم غير موجود");
      const now = new Date();
      const closeReports = (status: "actioned" | "dismissed") =>
        trx.updateTable("reviewReports").set({ status, resolvedBy: user.id, resolvedAt: now }).where("reviewId", "=", review.id).where("status", "=", "open").execute();

      let nextStatus = review.status as "published" | "hidden";
      if (input.action === "hide") {
        await trx.updateTable("reviews").set({ status: "hidden", hiddenReason: input.note || "admin", hiddenAt: now, hiddenBy: user.id }).where("id", "=", review.id).execute();
        await closeReports("actioned");
        nextStatus = "hidden";
        if (review.status !== "hidden") {
          await trx.insertInto("notifications").values({
            userId: review.buyerId,
            titleAr: "تم إخفاء تقييمك",
            titleEn: "Your review was hidden",
            bodyAr: "خالف تقييمك إرشادات المجتمع فتم إخفاؤه من صفحة المنتج.",
            bodyEn: "Your review broke the community guidelines and was removed from the product page.",
          }).execute();
        }
      } else if (input.action === "restore") {
        await trx.updateTable("reviews").set({ status: "published", hiddenReason: null, hiddenAt: null, hiddenBy: null }).where("id", "=", review.id).execute();
        await closeReports("dismissed");
        nextStatus = "published";
      } else {
        await closeReports("dismissed");
      }
      await trx.insertInto("roleAuditLogs").values({
        actorId: user.id, targetUserId: review.buyerId, roleKey: "review", action: `review_${input.action}`,
        previousData: { status: review.status }, newData: { status: nextStatus, note: input.note || null, reviewId: review.id },
      }).execute();
      return { reviewId: review.id, status: nextStatus } satisfies OutputType;
    });
    return new Response(superjson.stringify(result));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return new Response(superjson.stringify({ error: "Not authenticated" }), { status: 401 });
    console.error("Moderate review error:", error);
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Unable to moderate review" }), { status: 400 });
  }
}

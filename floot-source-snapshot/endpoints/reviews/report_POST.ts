import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { schema, OutputType } from "./report_POST.schema";
import superjson from "superjson";

/** Distinct open reports that hide a review until a moderator looks at it. */
const AUTO_HIDE_AT = 3;

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    const input = schema.parse(superjson.parse(await request.text()));

    const result = await db.transaction().execute(async (trx) => {
      const review = await trx.selectFrom("reviews").select(["id", "buyerId", "status"]).where("id", "=", input.reviewId).forUpdate().executeTakeFirst();
      if (!review || review.status !== "published") throw new Error("التقييم غير موجود");
      if (review.buyerId === user.id) throw new Error("لا يمكنك الإبلاغ عن تقييمك الخاص");

      const already = await trx.selectFrom("reviewReports").select("id").where("reviewId", "=", review.id).where("reporterId", "=", user.id).executeTakeFirst();
      if (already) throw new Error("سبق أن أبلغت عن هذا التقييم، شكرًا لك.");

      await trx.insertInto("reviewReports").values({ reviewId: review.id, reporterId: user.id, reason: input.reason, details: input.details || null }).execute();
      const open = await trx.selectFrom("reviewReports").select((eb) => eb.fn.countAll<string>().as("total")).where("reviewId", "=", review.id).where("status", "=", "open").executeTakeFirstOrThrow();

      let hidden = false;
      if (Number(open.total) >= AUTO_HIDE_AT) {
        await trx.updateTable("reviews").set({ status: "hidden", hiddenReason: "auto_reports", hiddenAt: new Date() }).where("id", "=", review.id).execute();
        await trx.insertInto("notifications").values({
          userId: review.buyerId,
          titleAr: "تم إخفاء تقييمك مؤقتًا",
          titleEn: "Your review was hidden for now",
          bodyAr: "تلقى تقييمك عدة بلاغات وهو الآن قيد مراجعة الإدارة.",
          bodyEn: "Your review received several reports and is being checked by the team.",
        }).execute();
        hidden = true;
      }
      return hidden;
    });
    return new Response(superjson.stringify({ reported: true, hidden: result } satisfies OutputType));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return new Response(superjson.stringify({ error: "سجّل الدخول للإبلاغ عن تقييم" }), { status: 401 });
    console.error("Report review error:", error);
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "تعذر إرسال البلاغ" }), { status: 400 });
  }
}

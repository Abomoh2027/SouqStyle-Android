import { getInfo, getUrl } from "@floot/storage";
import { db } from "../../helpers/db";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { findReviewableOrderItem } from "../../helpers/findReviewableOrderItem";
import type { ReviewPhoto } from "../../helpers/parseReviewPhotos";
import { schema, OutputType } from "./submit_POST.schema";
import superjson from "superjson";

export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    const input = schema.parse(superjson.parse(await request.text()));

    const eligible = await findReviewableOrderItem(user.id, input.productId);
    if (!eligible) {
      return new Response(superjson.stringify({ error: "يمكنك تقييم المنتج بعد استلام طلبك فقط." }), { status: 403 });
    }

    const comment = input.comment ? input.comment : null;
    const existing = await db.selectFrom("reviews").select(["id", "status"]).where("productId", "=", input.productId).where("buyerId", "=", user.id).executeTakeFirst();
    if (existing?.status === "hidden") {
      return new Response(superjson.stringify({ error: "تم إخفاء تقييمك من قبل الإدارة ولا يمكن تعديله." }), { status: 403 });
    }

    // Photos: each file must live in this buyer's own folder and must really exist in public storage.
    const photos: ReviewPhoto[] = [];
    for (const filename of [...new Set(input.photos)]) {
      if (!filename.startsWith(`reviews/${user.id}/`) || filename.includes("..")) throw new Error("مرجع صورة غير صالح");
      const info = await getInfo({ visibility: "public", filename });
      if (!info.ok || !info.exists) throw new Error("لم يكتمل رفع إحدى الصور، أعد المحاولة.");
      const link = await getUrl({ visibility: "public", filename });
      if (!link.ok) throw new Error("تعذر قراءة إحدى الصور");
      photos.push({ filename, url: link.url });
    }
    const photosJson = JSON.stringify(photos);

    if (existing) {
      await db.updateTable("reviews").set({ rating: input.rating, comment, photos: photosJson }).where("id", "=", existing.id).execute();
      return new Response(superjson.stringify({ review: { id: existing.id, rating: input.rating, comment, photos }, updated: true } satisfies OutputType));
    }

    const created = await db
      .insertInto("reviews")
      .values({ productId: input.productId, buyerId: user.id, orderItemId: eligible.orderItemId, rating: input.rating, comment, photos: photosJson })
      .returning(["id", "rating", "comment"])
      .executeTakeFirstOrThrow();

    // Tell the store owner that a customer left feedback.
    const product = await db
      .selectFrom("products")
      .innerJoin("sellerStores", "sellerStores.id", "products.storeId")
      .select(["products.titleAr as titleAr", "products.titleEn as titleEn", "sellerStores.ownerId as ownerId"])
      .where("products.id", "=", input.productId)
      .executeTakeFirst();
    if (product && product.ownerId !== user.id) {
      await db.insertInto("notifications").values({
        userId: product.ownerId,
        titleAr: "تقييم جديد على منتجك",
        titleEn: "New review on your product",
        bodyAr: `حصل المنتج «${product.titleAr}» على تقييم ${input.rating} من 5.`,
        bodyEn: `"${product.titleEn}" received a ${input.rating}/5 review.`,
      }).execute();
    }

    return new Response(superjson.stringify({ review: { ...created, photos }, updated: false } satisfies OutputType), { status: 201 });
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return new Response(superjson.stringify({ error: "سجّل الدخول لإضافة تقييم" }), { status: 401 });
    console.error("Submit review error:", error);
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "تعذر حفظ التقييم" }), { status: 400 });
  }
}

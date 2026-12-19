import { upload } from "@floot/storage";
import { randomUUID } from "crypto";
import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { findReviewableOrderItem } from "../../helpers/findReviewableOrderItem";
import { schema, OutputType } from "./photo-upload-url_POST.schema";
import superjson from "superjson";

const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

// Only buyers who could actually leave this review may upload photos for it, which also bounds storage abuse.
export async function handle(request: Request) {
  try {
    const { user } = await getServerUserSession(request);
    const input = schema.parse(superjson.parse(await request.text()));
    if (!(await findReviewableOrderItem(user.id, input.productId))) {
      return new Response(superjson.stringify({ error: "يمكنك رفع صور التقييم بعد استلام طلبك فقط." }), { status: 403 });
    }
    const storageFilename = `reviews/${user.id}/${randomUUID()}.${extensions[input.contentType]}`;
    const result = await upload({ visibility: "public", filename: storageFilename, contentType: input.contentType, sizeBytes: input.sizeBytes, ifAbsent: true });
    const output: OutputType = result.ok
      ? { ok: true, presignedUrl: result.presignedUrl, url: result.url, headers: result.headers, storageFilename }
      : { ok: false, error: result.error };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return new Response(superjson.stringify({ error: "سجّل الدخول لرفع الصور" }), { status: 401 });
    console.error("Review photo upload URL error:", error);
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "تعذر تجهيز رفع الصورة" }), { status: 400 });
  }
}

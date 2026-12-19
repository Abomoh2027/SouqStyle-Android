import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  productId: z.string().uuid(),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().positive().max(5 * 1024 * 1024),
});
export type InputType = z.infer<typeof schema>;
export type OutputType =
  | { ok: true; presignedUrl: string; url: string; headers: Record<string, string>; storageFilename: string }
  | { ok: false; error: { code: string; message: string } };

export const postReviewPhotoUploadUrl = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const response = await fetch("/_api/reviews/photo-upload-url", {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(superjson.parse<{ error?: string }>(text).error || "Could not prepare photo upload");
  return superjson.parse<OutputType>(text);
};

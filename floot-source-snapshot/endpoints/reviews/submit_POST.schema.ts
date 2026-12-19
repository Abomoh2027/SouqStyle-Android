import { z } from "zod";
import superjson from "superjson";
import type { ReviewPhoto } from "../../helpers/parseReviewPhotos";

export const schema = z.object({
  productId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().default(""),
  /** Storage filenames returned by photo-upload-url; the server re-checks every one. */
  photos: z.array(z.string().min(5).max(200)).max(4).optional().default([]),
});
export type InputType = z.input<typeof schema>;
export type OutputType = { review: { id: string; rating: number; comment: string | null; photos: ReviewPhoto[] }; updated: boolean };

export const postSubmitReview = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const response = await fetch("/_api/reviews/submit", {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(superjson.parse<{ error?: string }>(text).error || "Could not save review");
  return superjson.parse<OutputType>(text);
};

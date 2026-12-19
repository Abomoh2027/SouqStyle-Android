import { z } from "zod";
import superjson from "superjson";
import type { ReviewPhoto } from "../../helpers/parseReviewPhotos";

export const schema = z.object({ productId: z.string().uuid() });
export type InputType = z.infer<typeof schema>;

export type ReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  authorName: string;
  verified: boolean;
  createdAt: Date;
  isMine: boolean;
  photos: ReviewPhoto[];
  /** Only ever true for the author's own review: hidden reviews are invisible to everyone else. */
  hidden: boolean;
};

export type OutputType = {
  summary: { average: number; count: number; distribution: Record<"1" | "2" | "3" | "4" | "5", number> };
  reviews: ReviewItem[];
  /** True when the signed-in buyer has a delivered order containing this product. */
  canReview: boolean;
  myReview: { id: string; rating: number; comment: string | null; photos: ReviewPhoto[]; hidden: boolean } | null;
};

export const getProductReviews = async (productId: string, init?: RequestInit): Promise<OutputType> => {
  const validated = schema.parse({ productId });
  const response = await fetch(`/_api/marketplace/reviews?productId=${encodeURIComponent(validated.productId)}`, { method: "GET", credentials: "include", ...init });
  const text = await response.text();
  if (!response.ok) throw new Error(superjson.parse<{ error?: string }>(text).error || "Could not load reviews");
  return superjson.parse<OutputType>(text);
};

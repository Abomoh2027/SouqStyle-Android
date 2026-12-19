import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({
  reviewId: z.string().uuid(),
  /** hide: remove from the store page; restore: publish again; dismiss: keep it published and close the reports. */
  action: z.enum(["hide", "restore", "dismiss"]),
  note: z.string().trim().max(300).optional().default(""),
});
export type InputType = z.input<typeof schema>;
export type OutputType = { reviewId: string; status: "published" | "hidden" };

export const postModerateReview = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const response = await fetch("/_api/admin/moderate-review", {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(superjson.parse<{ error?: string }>(text).error || "Could not moderate review");
  return superjson.parse<OutputType>(text);
};

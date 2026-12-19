import { z } from "zod";
import superjson from "superjson";

export const reportReasons = ["spam", "offensive", "irrelevant", "fake", "other"] as const;
export const schema = z.object({
  reviewId: z.string().uuid(),
  reason: z.enum(reportReasons),
  details: z.string().trim().max(500).optional().default(""),
});
export type InputType = z.input<typeof schema>;
export type OutputType = { reported: true; hidden: boolean };

export const postReportReview = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const response = await fetch("/_api/reviews/report", {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const text = await response.text();
  if (!response.ok) throw new Error(superjson.parse<{ error?: string }>(text).error || "Could not send report");
  return superjson.parse<OutputType>(text);
};

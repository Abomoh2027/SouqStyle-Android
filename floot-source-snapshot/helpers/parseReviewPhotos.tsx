export type ReviewPhoto = { filename: string; url: string };

/** Reads the jsonb `photos` column defensively: anything that is not a {filename, url} pair is dropped. */
export function parseReviewPhotos(value: unknown): ReviewPhoto[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const { filename, url } = entry as Record<string, unknown>;
    return typeof filename === "string" && typeof url === "string" ? [{ filename, url }] : [];
  });
}

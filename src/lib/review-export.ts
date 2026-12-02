import type { ReviewRow } from "./review-intelligence";

export function buildReviewExportRows(
  uploadedReviews: ReviewRow[] | null,
): Record<string, string>[] {
  return (uploadedReviews ?? []).map((row) =>
    Object.entries(row).reduce<Record<string, string>>((record, [key, value]) => {
      record[key] = value === null || value === undefined ? "" : String(value);
      return record;
    }, {}),
  );
}

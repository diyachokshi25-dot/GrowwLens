import {
  getReviewDate,
  getReviewField,
  getReviewRating,
  getRecentReviewRows,
  getReviewTheme,
} from "./review-intelligence";
import type { ReviewRow } from "./review-intelligence";

export type ReviewExplorerRow = {
  id: string;
  date: string;
  title: string;
  text: string;
  platform: string;
  rating: number | null;
  theme: string;
};

export type ReviewRatingSummary = {
  positive: number;
  neutral: number;
  negative: number;
  rated: number;
};

export function buildReviewExplorerRows(
  rows: ReviewRow[],
  dateRange: { from: string; to: string },
): ReviewExplorerRow[] {
  return getRecentReviewRows(rows).flatMap((row, index) => {
    const date = getReviewDate(row);
    if (!date || date < dateRange.from || date > dateRange.to) return [];

    return [{
      id: `${date}-${index}`,
      date,
      title: getReviewField(row, "review_title").trim(),
      text: getReviewField(row, "review_text").trim(),
      platform: getReviewField(row, "platform").trim() || "Review",
      rating: getReviewRating(row),
      theme: getReviewTheme(row) ?? "Unclassified",
    }];
  });
}

export function summarizeReviewRatings(rows: ReviewExplorerRow[]): ReviewRatingSummary {
  const summary: ReviewRatingSummary = {
    positive: 0,
    neutral: 0,
    negative: 0,
    rated: 0,
  };

  for (const row of rows) {
    if (row.rating === null || row.rating < 1 || row.rating > 5) continue;
    summary.rated += 1;
    if (row.rating >= 4) summary.positive += 1;
    else if (row.rating <= 2) summary.negative += 1;
    else summary.neutral += 1;
  }

  return summary;
}

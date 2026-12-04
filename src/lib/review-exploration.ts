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

export const MAX_DISPLAYED_REVIEW_ROWS = 500;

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

export function selectRelevantReviewRows(
  rows: ReviewExplorerRow[],
  limit = MAX_DISPLAYED_REVIEW_ROWS,
): ReviewExplorerRow[] {
  if (!Number.isSafeInteger(limit) || limit < 0) {
    throw new Error("The review display limit must be a non-negative integer.");
  }

  const grouped = new Map<string, ReviewExplorerRow[]>();
  for (const row of rows) {
    if (row.theme === "Unclassified" || (!row.title.trim() && !row.text.trim())) continue;
    const themeRows = grouped.get(row.theme) ?? [];
    themeRows.push(row);
    grouped.set(row.theme, themeRows);
  }

  const groups = Array.from(grouped, ([theme, themeRows]) => ({
    theme,
    rows: themeRows.sort(
      (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
    ),
  }));
  const relevantCount = groups.reduce((count, group) => count + group.rows.length, 0);
  const selectedCount = Math.min(limit, relevantCount);
  if (selectedCount === 0) return [];

  const allocations = groups.map((group) => {
    const exactCount = (selectedCount * group.rows.length) / relevantCount;
    return {
      ...group,
      count: Math.floor(exactCount),
      remainder: exactCount % 1,
    };
  });
  let remaining = selectedCount - allocations.reduce((count, group) => count + group.count, 0);
  const remainderOrder = allocations
    .slice()
    .sort((a, b) => b.remainder - a.remainder || a.theme.localeCompare(b.theme));

  for (const group of remainderOrder) {
    if (remaining === 0) break;
    if (group.count < group.rows.length) {
      group.count += 1;
      remaining -= 1;
    }
  }

  return allocations
    .flatMap((group) => group.rows.slice(0, group.count))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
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

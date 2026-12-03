import assert from "node:assert/strict";
import test from "node:test";
import { buildReviewExplorerRows, summarizeReviewRatings } from "./review-exploration";
import { analyzeReviews } from "./review-intelligence";

test("builds review rows with the existing first-match theme and analyzed date window", () => {
  const rows = buildReviewExplorerRows(
    [
      {
        review_date: "2026-11-20T10:00:00Z",
        review_title: "Sell charges",
        review_text: "Brokerage and stock investment details were unclear.",
        rating: "2",
      },
      {
        review_date: "2026-08-01",
        review_text: "An older review outside the analysis window.",
      },
      {
        review_date: "not-a-date",
        review_text: "A row without a usable date.",
      },
    ],
    { from: "2026-11-01", to: "2026-11-30" },
  );

  assert.equal(rows.length, 1);
  assert.equal(rows[0].theme, "Fee & charge clarity");
  assert.equal(rows[0].title, "Sell charges");
  assert.equal(rows[0].rating, 2);
});

test("summarizes only valid one-to-five star ratings", () => {
  const rows = buildReviewExplorerRows(
    [
      { review_date: "2026-11-20", review_text: "Positive.", rating: "5" },
      { review_date: "2026-11-21", review_text: "Negative.", rating: "1" },
      { review_date: "2026-11-22", review_text: "Neutral.", rating: "3" },
      { review_date: "2026-11-23", review_text: "Unrated." },
      { review_date: "2026-11-24", review_text: "Outside rating scale.", rating: "8" },
    ],
    { from: "2026-11-20", to: "2026-11-24" },
  );

  assert.deepEqual(summarizeReviewRatings(rows), {
    positive: 1,
    neutral: 1,
    negative: 1,
    rated: 3,
  });
});

test("uses the same exact 84-day cutoff as review analysis", () => {
  const rows = [
    { review_date: "2026-11-24T12:00:00Z", review_text: "Latest review." },
    { review_date: "2026-09-01T11:00:00Z", review_text: "Just outside the cutoff." },
    { review_date: "2026-09-01T13:00:00Z", review_text: "Inside the cutoff." },
  ];
  const dateRange = { from: "2026-09-01", to: "2026-11-24" };

  assert.equal(analyzeReviews(rows).totalReviews, 2);
  assert.equal(buildReviewExplorerRows(rows, dateRange).length, 2);
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import Papa from "papaparse";
import {
  buildReviewExplorerRows,
  selectRelevantReviewRows,
  summarizeReviewRatings,
} from "./review-exploration";
import { analyzeReviews } from "./review-intelligence";
import type { ReviewRow } from "./review-intelligence";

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

test("selects a theme-balanced, recent subset and omits unclassified rows", () => {
  const rows = [
    { id: "a1", date: "2026-11-24", title: "", text: "A", platform: "Play", rating: 1, theme: "Trading" },
    { id: "a2", date: "2026-11-23", title: "", text: "A", platform: "Play", rating: 2, theme: "Trading" },
    { id: "a3", date: "2026-11-22", title: "", text: "A", platform: "Play", rating: 3, theme: "Trading" },
    { id: "a4", date: "2026-11-21", title: "", text: "A", platform: "Play", rating: 4, theme: "Trading" },
    { id: "b1", date: "2026-11-24", title: "", text: "B", platform: "Play", rating: 1, theme: "Fees" },
    { id: "b2", date: "2026-11-23", title: "", text: "B", platform: "Play", rating: 2, theme: "Fees" },
    { id: "c1", date: "2026-11-24", title: "", text: "C", platform: "Play", rating: 3, theme: "Unclassified" },
  ];

  const selected = selectRelevantReviewRows(rows, 3);

  assert.deepEqual(selected.map((row) => row.id), ["a1", "b1", "a2"]);
  assert.deepEqual(
    selected.reduce<Record<string, number>>((counts, row) => {
      counts[row.theme] = (counts[row.theme] ?? 0) + 1;
      return counts;
    }, {}),
    { Trading: 2, Fees: 1 },
  );
});

test("returns all relevant rows when fewer than the display limit qualify", () => {
  const rows = [
    { id: "a", date: "2026-11-24", title: "", text: "A", platform: "Play", rating: null, theme: "Trading" },
    { id: "b", date: "2026-11-23", title: "", text: "B", platform: "Play", rating: null, theme: "Unclassified" },
  ];

  assert.deepEqual(selectRelevantReviewRows(rows, 500).map((row) => row.id), ["a"]);
});

test("bundles 500 unique, theme-matched demo reviews", () => {
  const parsed = Papa.parse<ReviewRow>(
    readFileSync("public/reviews_sample.csv", "utf8"),
    { header: true, skipEmptyLines: "greedy" },
  );
  const rows = selectRelevantReviewRows(
    buildReviewExplorerRows(parsed.data, { from: "2026-09-03", to: "2026-11-24" }),
  );

  assert.equal(parsed.errors.length, 0);
  assert.equal(rows.length, 500);
  assert.equal(new Set(rows.map((row) => row.id)).size, 500);
  assert.ok(rows.every((row) => row.theme !== "Unclassified"));
  assert.equal(new Set(rows.map((row) => row.theme)).size, 5);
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

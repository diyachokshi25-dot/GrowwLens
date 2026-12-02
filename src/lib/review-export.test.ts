import assert from "node:assert/strict";
import test from "node:test";
import { buildReviewExportRows } from "./review-export";

test("exports every uploaded row and normalizes its cell values", () => {
  const rows = buildReviewExportRows(
    [
      { review_date: "2026-11-20", review_text: "First review", rating: 4 },
      { review_date: "2026-11-21", review_text: "Second review", rating: null },
    ],
  );

  assert.deepEqual(rows, [
    { review_date: "2026-11-20", review_text: "First review", rating: "4" },
    { review_date: "2026-11-21", review_text: "Second review", rating: "" },
  ]);
});

test("does not create export rows when no source CSV is available", () => {
  assert.deepEqual(buildReviewExportRows(null), []);
});

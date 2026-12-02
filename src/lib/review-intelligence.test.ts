import assert from "node:assert/strict";
import test from "node:test";
import { analyzeReviews } from "./review-intelligence";

test("analyzes recent reviews and isolates a sell-side fee clarity signal", () => {
  const report = analyzeReviews([
    {
      review_date: "2026-11-20T10:00:00Z",
      rating: "2",
      review_text:
        "When I sell stocks, charges are not clearly displayed before confirming the order.",
      platform: "Google Play",
    },
    {
      review_date: "2026-11-18T10:00:00Z",
      rating: "3",
      review_text: "Mutual fund NAV amount is different after refresh.",
      platform: "Google Play",
    },
    {
      review_date: "2026-08-01T10:00:00Z",
      rating: "1",
      review_text: "Hidden charges when I sell my stock.",
      platform: "Google Play",
    },
  ]);

  assert.equal(report.totalReviews, 2);
  assert.equal(report.feeIssue.feeMentionCount, 1);
  assert.equal(report.feeIssue.clarityCandidateCount, 1);
  assert.equal(report.feeIssue.sellSideCandidateCount, 1);
  assert.equal(report.feeIssue.evidence?.date, "2026-11-20");
  assert.equal(report.unclassifiedCount, 0);
});

test("rejects CSVs without usable review dates", () => {
  assert.throws(
    () => analyzeReviews([{ rating: "1", review_text: "A review without a date" }]),
    /No valid review_date/,
  );
});

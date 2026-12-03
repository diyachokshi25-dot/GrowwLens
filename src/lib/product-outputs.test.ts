import assert from "node:assert/strict";
import test from "node:test";
import { demoReport } from "./demo-report";
import { buildTemplateDraft, countPulseWords, OFFICIAL_SOURCES } from "./product-outputs";
import { analyzeReviews } from "./review-intelligence";

test("builds a bounded pulse and fact-checked fee explainer", () => {
  const drafts = buildTemplateDraft(demoReport, "2026-12-02");

  assert.ok(countPulseWords(drafts.weeklyPulse) <= 250);
  assert.equal(drafts.weeklyPulse.actionIdeas.length, 3);
  assert.equal(drafts.weeklyPulse.supportingQuotes.length, 3);
  assert.ok(drafts.feeExplainer.bullets.length <= 6);
  assert.equal(drafts.feeExplainer.lastChecked, "2026-12-02");
  assert.deepEqual(drafts.feeExplainer.sourceLinks, [...OFFICIAL_SOURCES]);
  assert.ok(drafts.feeExplainer.bullets.some((bullet) => bullet.includes("contract note")));
});

test("keeps template actions aligned with the order of the top themes", () => {
  const report = {
    ...demoReport,
    topThemes: [
      demoReport.themes[3],
      demoReport.themes[4],
      demoReport.themes[0],
    ],
  };
  const drafts = buildTemplateDraft(report, "2026-12-02");

  assert.match(drafts.weeklyPulse.actionIdeas[0], /sell and order-confirmation flow/);
  assert.match(drafts.weeklyPulse.actionIdeas[1], /app version, device, and time/);
  assert.match(drafts.weeklyPulse.actionIdeas[2], /portfolio and NAV refresh/);
});

test("fills missing theme quotes from real uploaded reviews without changing theme selection", () => {
  const rows = [
    {
      review_date: "2026-11-20",
      rating: "5",
      platform: "Google Play",
      review_text: "Brokerage charges should be easy to review before confirming a sell order.",
    },
    {
      review_date: "2026-11-21",
      rating: "5",
      platform: "Google Play",
      review_text: "My F&O order execution was delayed and the order status was not clear.",
    },
    {
      review_date: "2026-11-22",
      rating: "5",
      platform: "Google Play",
      review_text: "My mutual fund portfolio value and NAV do not match after refresh.",
    },
  ];
  const report = analyzeReviews(rows);
  const drafts = buildTemplateDraft(report, "2026-12-02", rows);

  assert.equal(report.quotes.length, 0);
  assert.equal(drafts.weeklyPulse.supportingQuotes.length, 3);
  assert.ok(countPulseWords(drafts.weeklyPulse) <= 250);
  assert.deepEqual(
    drafts.weeklyPulse.supportingQuotes.map((quote) => quote.theme),
    report.topThemes.map((theme) => theme.name),
  );
  assert.ok(drafts.weeklyPulse.supportingQuotes.every((quote) => quote.platform === "Google Play"));
});

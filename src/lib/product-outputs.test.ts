import assert from "node:assert/strict";
import test from "node:test";
import { demoReport } from "./demo-report";
import { buildTemplateDraft, countPulseWords, OFFICIAL_SOURCES } from "./product-outputs";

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

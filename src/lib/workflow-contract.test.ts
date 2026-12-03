import assert from "node:assert/strict";
import test from "node:test";
import { demoReport } from "./demo-report";
import { buildProductEmailDraft } from "./product-email";
import { buildTemplateDraft } from "./product-outputs";
import { isWorkflowPayload, type WorkflowPayload } from "./workflow-contract";

function createPayload(): WorkflowPayload {
  const date = "2026-12-02";
  const drafts = buildTemplateDraft(demoReport, date);
  const email = buildProductEmailDraft(drafts, demoReport.feeIssue.title, date);
  return {
    runId: "e6078f5d-ecde-4ac8-8a77-f79c7ba8a663",
    date,
    topThemes: drafts.weeklyPulse.topThemes,
    weeklyPulse: drafts.weeklyPulse,
    identifiedFeeIssue: demoReport.feeIssue.title,
    feeExplanation: drafts.feeExplainer.bullets,
    sourceLinks: drafts.feeExplainer.sourceLinks,
    lastChecked: drafts.feeExplainer.lastChecked,
    gmail: {
      recipient: "support@example.com",
      subject: email.subject,
      body: email.body,
    },
  };
}

test("accepts a complete approved workflow payload", () => {
  assert.equal(isWorkflowPayload(createPayload()), true);
});

test("rejects malformed dates, unapproved source domains, and unsafe email headers", () => {
  const invalidDate = createPayload();
  invalidDate.date = "2026-02-31";
  assert.equal(isWorkflowPayload(invalidDate), false);

  const unapprovedSource = createPayload();
  unapprovedSource.sourceLinks[0] = {
    label: "Unexpected source",
    url: "https://example.com/fees",
  };
  assert.equal(isWorkflowPayload(unapprovedSource), false);

  const unsafeSubject = createPayload();
  unsafeSubject.gmail.subject = "Weekly pulse\r\nBcc: other@example.com";
  assert.equal(isWorkflowPayload(unsafeSubject), false);
});

test("rejects weekly pulses that exceed the 250-word limit", () => {
  const payload = createPayload();
  payload.weeklyPulse.summary = Array.from({ length: 260 }, () => "word").join(" ");
  assert.equal(isWorkflowPayload(payload), false);
});

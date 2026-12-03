import assert from "node:assert/strict";
import test from "node:test";
import { workflowPayloadSchema } from "../src/workflow-schema.js";
import type { WorkflowPayload } from "../src/workflow-schema.js";

function createPayload(): WorkflowPayload {
  return {
    runId: "e6078f5d-ecde-4ac8-8a77-f79c7ba8a663",
    date: "2026-12-02",
    topThemes: ["Investments", "Trading", "Support"],
    weeklyPulse: {
      summary: "Customers report intermittent issues with portfolio data and trade execution.",
      topThemes: ["Investments", "Trading", "Support"],
      supportingQuotes: [
        { theme: "Investments", rating: 2, date: "2026-11-30", platform: "App Store", text: "My portfolio value is not updating." },
        { theme: "Trading", rating: 1, date: "2026-11-29", platform: "Play Store", text: "The order status was unclear." },
        { theme: "Support", rating: 2, date: "2026-11-28", platform: "App Store", text: "I am not sure why this charge was applied." },
      ],
      keyObservation: "Several reviews request clearer status and charge information.",
      actionIdeas: ["Review portfolio refresh.", "Audit order states.", "Clarify fee breakdowns."],
    },
    identifiedFeeIssue: "Confusion about charges on sell transactions.",
    feeExplanation: ["DP charges are separate from brokerage."],
    sourceLinks: [
      { label: "Groww pricing", url: "https://groww.in/pricing" },
      { label: "Brokerage calculator", url: "https://groww.in/calculators/brokerage-calculator" },
    ],
    lastChecked: "2026-12-02",
    gmail: {
      recipient: "support@example.com",
      subject: "Weekly Product Pulse + Customer Clarification — 2026-12-02",
      body: "Weekly Product Pulse and fee explanation.",
    },
  };
}

test("validates the structured approved workflow payload", () => {
  assert.equal(workflowPayloadSchema.safeParse(createPayload()).success, true);
});

test("rejects unsafe source links, invalid dates, and more than six explanation bullets", () => {
  const badSource = createPayload();
  badSource.sourceLinks[0] = { label: "Unexpected", url: "https://example.com/fees" };
  assert.equal(workflowPayloadSchema.safeParse(badSource).success, false);

  const badDate = createPayload();
  badDate.date = "2026-02-31";
  assert.equal(workflowPayloadSchema.safeParse(badDate).success, false);

  const tooManyBullets = createPayload();
  tooManyBullets.feeExplanation = Array.from({ length: 7 }, () => "Fee detail.");
  assert.equal(workflowPayloadSchema.safeParse(tooManyBullets).success, false);
});

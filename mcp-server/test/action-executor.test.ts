import assert from "node:assert/strict";
import test from "node:test";
import type { ActionLedger } from "../src/action-executor.js";
import { executeIdempotentAction } from "../src/action-executor.js";
import type { ClaimResult, StoredAction } from "../src/action-store.js";
import type { WorkflowAction, WorkflowPayload } from "../src/workflow-schema.js";

function createPayload(): WorkflowPayload {
  return {
    runId: "e6078f5d-ecde-4ac8-8a77-f79c7ba8a663",
    date: "2026-12-02",
    topThemes: ["Investments", "Trading", "Support"],
    weeklyPulse: {
      summary: "Customers report issues with investment data and trade execution.",
      topThemes: ["Investments", "Trading", "Support"],
      supportingQuotes: [
        { theme: "Investments", rating: 2, date: "2026-11-30", platform: "App Store", text: "My portfolio value is not updating." },
        { theme: "Trading", rating: 1, date: "2026-11-29", platform: "Play Store", text: "The order status was unclear." },
        { theme: "Support", rating: 2, date: "2026-11-28", platform: "App Store", text: "I am unsure why this charge was applied." },
      ],
      keyObservation: "Customers need clearer status and charge information.",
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

class MemoryLedger implements ActionLedger {
  private readonly rows = new Map<string, { hash: string; action: StoredAction }>();

  async claim(runId: string, action: WorkflowAction, contentHash: string): Promise<ClaimResult> {
    const key = `${runId}:${action}`;
    const existing = this.rows.get(key);
    if (existing && existing.hash !== contentHash) {
      throw new Error("This run ID is already bound to different approved content.");
    }
    if (existing?.action.status === "success") {
      return { kind: "success", action: existing.action };
    }
    if (existing?.action.status === "running") {
      return { kind: "running", action: existing.action };
    }
    this.rows.set(key, {
      hash: contentHash,
      action: this.makeAction(action, "running", null),
    });
    return { kind: "claimed" };
  }

  async finish(
    runId: string,
    action: WorkflowAction,
    result: { externalId: string; url: string; message: string },
  ): Promise<StoredAction> {
    const stored = this.rows.get(`${runId}:${action}`);
    assert.ok(stored);
    stored.action = {
      ...this.makeAction(action, "success", result.message),
      externalId: result.externalId,
      url: result.url,
    };
    return stored.action;
  }

  async fail(runId: string, action: WorkflowAction, message: string): Promise<StoredAction> {
    const stored = this.rows.get(`${runId}:${action}`);
    assert.ok(stored);
    stored.action = this.makeAction(action, "failed", message);
    return stored.action;
  }

  private makeAction(
    action: WorkflowAction,
    status: StoredAction["status"],
    message: string | null,
  ): StoredAction {
    return {
      action,
      status,
      externalId: null,
      url: null,
      message,
      updatedAt: new Date().toISOString(),
    };
  }
}

test("retries only the failed action and does not repeat the successful email send", async () => {
  const ledger = new MemoryLedger();
  const payload = createPayload();
  let notionCalls = 0;
  let gmailCalls = 0;

  const notion = () => {
    notionCalls += 1;
    return Promise.resolve({ externalId: "notion-block", url: "https://notion.so/log", message: "Appended." });
  };
  const firstGmailAttempt = () => {
    gmailCalls += 1;
    return Promise.reject(new Error("Temporary Gmail failure."));
  };
  const retryGmail = () => {
    gmailCalls += 1;
    return Promise.resolve({
      externalId: "sent-1",
      url: "https://mail.google.com/mail/u/0/#sent/sent-1",
      message: "Email sent.",
    });
  };
  const safeError = () => "Gmail temporarily unavailable.";

  const notionResult = await executeIdempotentAction("notion", payload, notion, ledger, safeError);
  const failedGmail = await executeIdempotentAction("gmail", payload, firstGmailAttempt, ledger, safeError);
  const repeatedNotion = await executeIdempotentAction("notion", payload, notion, ledger, safeError);
  const successfulGmail = await executeIdempotentAction("gmail", payload, retryGmail, ledger, safeError);

  assert.equal(notionResult.status, "success");
  assert.equal(failedGmail.status, "failed");
  assert.equal(repeatedNotion.status, "success");
  assert.equal(successfulGmail.status, "success");
  assert.equal(notionCalls, 1);
  assert.equal(gmailCalls, 2);
});

test("does not execute when the same run ID is paired with changed content", async () => {
  const ledger = new MemoryLedger();
  const payload = createPayload();
  let calls = 0;
  const run = () => {
    calls += 1;
    return Promise.resolve({ externalId: "notion-block", url: "https://notion.so/log", message: "Appended." });
  };
  await executeIdempotentAction("notion", payload, run, ledger, () => "Failed.");
  payload.gmail.recipient = "different@example.com";
  const changedResult = await executeIdempotentAction("notion", payload, run, ledger, () => "Failed.");

  assert.equal(changedResult.status, "failed");
  assert.match(changedResult.message ?? "", /different approved content/);
  assert.equal(calls, 1);
});

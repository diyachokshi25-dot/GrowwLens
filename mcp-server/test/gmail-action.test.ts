import assert from "node:assert/strict";
import test from "node:test";
import { sendGmailMessageWithTransport } from "../src/gmail-action.js";
import type { WorkflowPayload } from "../src/workflow-schema.js";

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
      subject: "Weekly Product Pulse — 2026-12-02",
      body: "Weekly Product Pulse and fee explanation.",
    },
  };
}

test("sends once and recognizes the sent message on a retry", async () => {
  const payload = createPayload();
  payload.gmail.body = "See https://groww.in/pricing.\n<script>alert(1)</script>";
  const sentMessageId = `growwlens.${payload.runId}@growwlens.local`;
  let recordedSentId: string | null = null;
  let capturedMessage = "";
  let sendCalls = 0;
  const transport = {
    findSentMessage: async (messageId: string) => {
      assert.equal(messageId, sentMessageId);
      return recordedSentId;
    },
    sendMessage: async (raw: string) => {
      sendCalls += 1;
      const message = Buffer.from(raw, "base64url").toString("utf8");
      capturedMessage = message;
      assert.match(message, /To: support@example\.com/);
      assert.match(message, new RegExp(`Message-ID: <${sentMessageId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}>`));
      recordedSentId = "gmail-message-123";
      return recordedSentId;
    },
  };

  const firstResult = await sendGmailMessageWithTransport(payload, transport);
  const retryResult = await sendGmailMessageWithTransport(payload, transport);

  assert.equal(firstResult.externalId, "gmail-message-123");
  assert.equal(firstResult.message, "Email sent from the connected Gmail account.");
  assert.match(retryResult.message, /already sent/);
  assert.equal(retryResult.externalId, "gmail-message-123");
  assert.equal(sendCalls, 1);
  const boundary = capturedMessage.match(/boundary="([^"]+)"/)?.[1];
  assert.ok(boundary);
  const encodedHtml = capturedMessage
    .split("Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n")[1]
    ?.split(`\r\n--${boundary}`)[0]
    .replace(/\r\n/g, "");
  assert.ok(encodedHtml);
  const html = Buffer.from(encodedHtml, "base64").toString("utf8");
  assert.match(html, /href="https:\/\/groww\.in\/pricing"/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /href="https:\/\/groww\.in\/pricing\."/);
});

test("recovers a sent message after an ambiguous send failure", async () => {
  const payload = createPayload();
  let searches = 0;
  const result = await sendGmailMessageWithTransport(payload, {
    findSentMessage: async () => {
      searches += 1;
      return searches === 1 ? null : "gmail-message-recovered";
    },
    sendMessage: async () => {
      throw new Error("Connection ended after Gmail accepted the message.");
    },
  });

  assert.equal(searches, 2);
  assert.equal(result.externalId, "gmail-message-recovered");
  assert.match(result.message, /recovered after a network interruption/);
});

test("reports an uncertain outcome if Gmail Sent cannot be checked after failure", async () => {
  let searches = 0;
  await assert.rejects(
    sendGmailMessageWithTransport(createPayload(), {
      findSentMessage: async () => {
        searches += 1;
        if (searches === 1) return null;
        throw new Error("Gmail search failed.");
      },
      sendMessage: async () => {
        throw new Error("Connection ended.");
      },
    }),
    /outcome is uncertain/,
  );
});

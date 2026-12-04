import assert from "node:assert/strict";
import test from "node:test";
import { demoReport } from "./demo-report";
import { buildTemplateDraft } from "./product-outputs";
import {
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildProductEmailDraft,
} from "./product-email";

test("builds an email from the product pulse, fee issue, and official sources", () => {
  const drafts = buildTemplateDraft(demoReport, "2026-12-02");
  const email = buildProductEmailDraft(drafts, demoReport.feeIssue.title, "2026-12-02");

  assert.equal(
    email.subject,
    "Weekly Product Pulse + Customer Clarification — 2026-12-02",
  );
  assert.ok(email.body.includes("WEEKLY PRODUCT PULSE"));
  assert.ok(email.body.includes(demoReport.feeIssue.title));
  assert.ok(email.body.includes(drafts.weeklyPulse.supportingQuotes[0].text));
  assert.ok(email.body.includes(drafts.feeExplainer.sourceLinks[0].url));
  assert.ok(email.body.includes("Last checked: 2026-12-02"));
});

test("creates a mailto URL that safely encodes subject and body", () => {
  const url = buildMailtoUrl(
    "person@example.com",
    "Weekly pulse & fees",
    "Summary line\nNext line",
  );

  assert.ok(url.startsWith("mailto:person@example.com?"));
  assert.ok(url.includes("subject=Weekly%20pulse%20%26%20fees"));
  assert.ok(url.includes("body=Summary%20line%0ANext%20line"));
});

test("creates a short Gmail compose URL with the recipient and subject", () => {
  const url = new URL(
    buildGmailComposeUrl(
      " person@example.com ",
      "Weekly pulse & fees",
    ),
  );

  assert.equal(url.origin, "https://mail.google.com");
  assert.equal(url.pathname, "/mail/");
  assert.equal(url.searchParams.get("view"), "cm");
  assert.equal(url.searchParams.get("fs"), "1");
  assert.equal(url.searchParams.get("to"), "person@example.com");
  assert.equal(url.searchParams.get("su"), "Weekly pulse & fees");
  assert.equal(url.searchParams.has("body"), false);
});

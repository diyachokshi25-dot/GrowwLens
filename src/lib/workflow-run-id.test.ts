import assert from "node:assert/strict";
import test from "node:test";
import { getWeeklyRunId, getWeeklySendRunId } from "./workflow-run-id";

test("reuses one run ID for dates within the same ISO week", () => {
  const monday = getWeeklyRunId("2026-12-07");
  const friday = getWeeklyRunId("2026-12-11");

  assert.equal(friday, monday);
  assert.equal(getWeeklyRunId("2026-12-31"), getWeeklyRunId("2027-01-01"));
  assert.match(monday, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i);
});

test("uses a new run ID for a different week and rejects invalid dates", () => {
  const firstWeek = getWeeklyRunId("2026-12-07");
  const nextWeek = getWeeklyRunId("2026-12-14");

  assert.notEqual(nextWeek, firstWeek);
  assert.throws(() => getWeeklyRunId("2026-02-31"), /valid ISO date/);
});

test("uses a separate stable ID for each exact email within a weekly run", async () => {
  const date = "2026-12-02";
  const email = {
    recipient: "recipient@example.com",
    subject: "Weekly pulse",
    body: "Reviewed message.",
  };
  const sendRunId = await getWeeklySendRunId(date, email);

  assert.notEqual(sendRunId, getWeeklyRunId(date));
  assert.equal(sendRunId, await getWeeklySendRunId(date, email));
  assert.notEqual(
    sendRunId,
    await getWeeklySendRunId(date, { ...email, body: "Edited message." }),
  );
  assert.match(
    sendRunId,
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
  );
});

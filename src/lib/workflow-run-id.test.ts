import assert from "node:assert/strict";
import test from "node:test";
import { getWeeklyRunId } from "./workflow-run-id";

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

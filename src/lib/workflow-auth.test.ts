import assert from "node:assert/strict";
import test from "node:test";
import {
  clearWorkflowSessionCookie,
  isWorkflowCodeValid,
  workflowSessionCookie,
} from "./workflow-auth";

test("verifies the internal access code without accepting a missing configuration", () => {
  const previous = process.env.GROWWLENS_WORKFLOW_ACCESS_CODE;
  process.env.GROWWLENS_WORKFLOW_ACCESS_CODE = "private-example-code";
  try {
    assert.equal(isWorkflowCodeValid("private-example-code"), true);
    assert.equal(isWorkflowCodeValid("incorrect-code"), false);
    delete process.env.GROWWLENS_WORKFLOW_ACCESS_CODE;
    assert.throws(() => isWorkflowCodeValid("private-example-code"), /not configured/);
  } finally {
    if (previous === undefined) delete process.env.GROWWLENS_WORKFLOW_ACCESS_CODE;
    else process.env.GROWWLENS_WORKFLOW_ACCESS_CODE = previous;
  }
});

test("issues an HttpOnly secure session cookie and a clearing cookie", () => {
  const cookie = workflowSessionCookie("session-token", true);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(clearWorkflowSessionCookie(true), /Max-Age=0/);
});

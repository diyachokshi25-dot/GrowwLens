import {
  hashWorkflowPayload,
  type ClaimResult,
  type StoredAction,
} from "./action-store.js";
import type { WorkflowAction, WorkflowPayload } from "./workflow-schema.js";

export type ActionLedger = {
  claim: (
    runId: string,
    action: WorkflowAction,
    contentHash: string,
  ) => Promise<ClaimResult>;
  finish: (
    runId: string,
    action: WorkflowAction,
    result: { externalId: string; url: string; message: string },
  ) => Promise<StoredAction>;
  fail: (runId: string, action: WorkflowAction, message: string) => Promise<StoredAction>;
};

export async function executeIdempotentAction(
  action: WorkflowAction,
  payload: WorkflowPayload,
  run: (payload: WorkflowPayload) => Promise<{ externalId: string; url: string; message: string }>,
  ledger: ActionLedger,
  formatProviderError: (error: unknown) => string,
): Promise<StoredAction> {
  let claim: ClaimResult;
  try {
    claim = await ledger.claim(payload.runId, action, hashWorkflowPayload(payload));
  } catch (error) {
    const message =
      error instanceof Error &&
      error.message === "This run ID is already bound to different approved content."
        ? error.message
        : "Could not verify the saved action state. No external action was started.";
    return failedResult(action, message);
  }

  if (claim.kind !== "claimed") return claim.action;

  let externalResult: { externalId: string; url: string; message: string };
  try {
    externalResult = await run(payload);
  } catch (error) {
    const message = formatProviderError(error);
    try {
      return await ledger.fail(payload.runId, action, message);
    } catch {
      return failedResult(
        action,
        "The action result could not be saved. Check its destination before retrying.",
      );
    }
  }

  try {
    return await ledger.finish(payload.runId, action, externalResult);
  } catch {
    return failedResult(
      action,
      "The external action may have succeeded, but its result could not be saved. Check the destination before retrying.",
    );
  }
}

function failedResult(action: WorkflowAction, message: string): StoredAction {
  return {
    action,
    status: "failed",
    externalId: null,
    url: null,
    message,
    updatedAt: new Date().toISOString(),
  };
}

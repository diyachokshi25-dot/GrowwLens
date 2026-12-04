import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import {
  failAction,
  finishAction,
  getRunActions,
  claimAction,
  type StoredAction,
} from "./action-store.js";
import { executeIdempotentAction } from "./action-executor.js";
import { sendGmailMessage } from "./gmail-action.js";
import { appendNotionEntry } from "./notion-action.js";
import {
  workflowPayloadSchema,
  workflowRunIdSchema,
  type WorkflowAction,
  type WorkflowPayload,
} from "./workflow-schema.js";

const actionOutputSchema = z.object({
  action: z.enum(["notion", "gmail"]),
  status: z.enum(["running", "success", "failed"]),
  message: z.string(),
  url: z.string().optional(),
  externalId: z.string().optional(),
});

export function createGrowwLensMcpServer(): McpServer {
  const server = new McpServer({ name: "growwlens-workflow", version: "1.0.0" });

  server.registerTool(
    "append_weekly_product_pulse",
    {
      title: "Append weekly Product Pulse to Notion",
      description:
        "Append the approved dated Product Pulse, quotes, fee issue, explanation, and sources to the configured Notion log. Repeated calls for the same run are idempotent.",
      inputSchema: z.object({ payload: workflowPayloadSchema }),
      outputSchema: actionOutputSchema,
    },
    async ({ payload }) => {
      const result = await executeAction("notion", payload, appendNotionEntry);
      return actionToolResult(result);
    },
  );

  server.registerTool(
    "send_gmail_message",
    {
      title: "Send the approved email with Gmail",
      description:
        "Send the email content explicitly approved by the GrowwLens user. Uses a stable Message-ID and checks Gmail Sent before retries to avoid duplicate sends.",
      inputSchema: z.object({ payload: workflowPayloadSchema }),
      outputSchema: actionOutputSchema,
    },
    async ({ payload }) => {
      const result = await executeAction("gmail", payload, sendGmailMessage);
      return actionToolResult(result);
    },
  );

  server.registerTool(
    "get_weekly_run_status",
    {
      title: "Get weekly run action status",
      description:
        "Read the saved Notion and Gmail action results for a run without performing either external action.",
      inputSchema: z.object({ runId: workflowRunIdSchema }),
      outputSchema: z.object({
        actions: z.array(actionOutputSchema),
      }),
    },
    async ({ runId }) => {
      const actions = await getRunActions(runId);
      const output = { actions: actions.map(toOutput) };
      return {
        content: [{ type: "text", text: JSON.stringify(output) }],
        structuredContent: output,
      };
    },
  );

  return server;
}

async function executeAction(
  action: WorkflowAction,
  payload: WorkflowPayload,
  run: (payload: WorkflowPayload) => Promise<{ externalId: string; url: string; message: string }>,
): Promise<StoredAction> {
  return executeIdempotentAction(
    action,
    payload,
    run,
    { claim: claimAction, finish: finishAction, fail: failAction },
    (error) => getPublicProviderError(action, error),
  );
}

function actionToolResult(action: StoredAction) {
  const output = toOutput(action);
  return {
    content: [{ type: "text" as const, text: JSON.stringify(output) }],
    structuredContent: output,
    ...(action.status === "failed" ? { isError: true } : {}),
  };
}

function toOutput(action: StoredAction) {
  return {
    action: action.action,
    status: action.status,
    message: action.message ?? `Action is ${action.status}.`,
    ...(action.url ? { url: action.url } : {}),
    ...(action.externalId ? { externalId: action.externalId } : {}),
  };
}

function getPublicProviderError(action: WorkflowAction, error: unknown): string {
  const status = getHttpStatus(error);
  if (action === "notion") {
    if (status === 401) return "Notion authentication failed. Check the integration token.";
    if (status === 403) return "Notion denied access. Share the log page with the integration and allow it to insert content.";
    if (status === 404) return "The Notion log page was not found or is not shared with the integration.";
    if (status === 429) return "Notion is rate-limiting requests. Retry in a little while.";
    if (status && status >= 500) return "Notion is temporarily unavailable. Retry the failed action.";
    if (isNetworkError(error)) return "Could not reach Notion. Check the connection and retry.";
  } else {
    if (status === 401 || getErrorCode(error) === "invalid_grant") {
      return "Google authentication expired or was revoked. Reconnect Gmail and update its refresh token.";
    }
    if (status === 403) return "Gmail denied access. Check that the Gmail API is enabled, the account granted gmail.send and gmail.readonly, and no account or API quota has been reached.";
    if (status === 429) return "Gmail is rate-limiting requests. Wait for the quota window to replenish, then retry.";
    if (status && status >= 500) return "Gmail is temporarily unavailable. Retry the failed action.";
    if (isNetworkError(error)) return "Could not reach Gmail. Check the connection and retry.";
  }

  if (error instanceof Error && error.message) return error.message;
  return `The ${action === "notion" ? "Notion append" : "Gmail send"} failed.`;
}

function getHttpStatus(error: unknown): number | undefined {
  if (!isRecord(error)) return undefined;
  if (typeof error.status === "number") return error.status;
  if (typeof error.code === "number") return error.code;
  return undefined;
}

function getErrorCode(error: unknown): string | undefined {
  if (isRecord(error) && typeof error.code === "string") return error.code;
  return undefined;
}

function isNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (!isRecord(error)) return false;
  return typeof error.code === "string" && /^(ECONN|ETIMEDOUT|ENOTFOUND)/.test(error.code);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

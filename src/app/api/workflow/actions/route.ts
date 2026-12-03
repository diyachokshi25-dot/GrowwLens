import { NextResponse } from "next/server";
import {
  consumeWorkflowRateLimit,
  getWorkflowSessionHash,
  isSameOriginRequest,
} from "@/lib/workflow-auth";
import { callGrowwLensMcpTool } from "@/lib/mcp-client";
import {
  isWorkflowAction,
  isWorkflowPayload,
  type WorkflowAction,
  type WorkflowActionResult,
  type WorkflowPayload,
} from "@/lib/workflow-contract";

export const maxDuration = 60;

const actionToolNames: Record<WorkflowAction, string> = {
  notion: "append_weekly_product_pulse",
  gmail: "create_gmail_draft",
};

export async function GET(request: Request) {
  let sessionHash: string | null;
  try {
    sessionHash = await getWorkflowSessionHash(request);
  } catch {
    return NextResponse.json({ error: "Internal action authentication is unavailable." }, { status: 503 });
  }
  if (!sessionHash) {
    return NextResponse.json({ error: "Sign in to internal actions first." }, { status: 401 });
  }

  try {
    const allowed = await consumeWorkflowRateLimit(`status:${sessionHash}`, 30, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many status checks. Wait a minute before trying again." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }
  } catch {
    return NextResponse.json({ error: "Internal action rate limiting is unavailable." }, { status: 503 });
  }

  const runId = new URL(request.url).searchParams.get("runId") ?? "";
  if (!isUuid(runId)) {
    return NextResponse.json({ error: "A valid weekly run ID is required." }, { status: 400 });
  }

  try {
    const result = await callGrowwLensMcpTool("get_weekly_run_status", { runId });
    const output = readStructuredContent(result);
    if (!output || !Array.isArray(output.actions)) {
      return NextResponse.json({ error: "The MCP service returned an invalid status." }, { status: 502 });
    }
    return NextResponse.json({ actions: output.actions });
  } catch {
    return NextResponse.json({ error: "Could not reach the secure MCP service." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "This request must come from GrowwLens." }, { status: 403 });
  }

  let sessionHash: string | null;
  try {
    sessionHash = await getWorkflowSessionHash(request);
  } catch {
    return NextResponse.json({ error: "Internal action authentication is unavailable." }, { status: 503 });
  }
  if (!sessionHash) {
    return NextResponse.json({ error: "Your internal actions session expired. Sign in again." }, { status: 401 });
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Could not read the approved workflow." }, { status: 400 });
  }
  if (rawBody.length > 60_000) {
    return NextResponse.json({ error: "The approved workflow is larger than allowed." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "The approved workflow is not valid JSON." }, { status: 400 });
  }
  if (
    !isRecord(body) ||
    body.approved !== true ||
    !isWorkflowPayload(body.payload) ||
    !Array.isArray(body.actions) ||
    body.actions.length < 1 ||
    body.actions.length > 2 ||
    !body.actions.every(isWorkflowAction) ||
    new Set(body.actions).size !== body.actions.length
  ) {
    return NextResponse.json({ error: "The approved workflow content is incomplete or invalid." }, { status: 400 });
  }
  const approvedPayload = body.payload;

  try {
    const allowed = await consumeWorkflowRateLimit(`actions:${sessionHash}`, 8, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Too many internal action requests. Wait a minute before trying again." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    }
  } catch {
    return NextResponse.json({ error: "Internal action rate limiting is unavailable." }, { status: 503 });
  }

  const results = await Promise.all(
    (body.actions as WorkflowAction[]).map((action) =>
      executeAction(action, approvedPayload),
    ),
  );
  return NextResponse.json({ results });
}

async function executeAction(
  action: WorkflowAction,
  payload: WorkflowPayload,
): Promise<WorkflowActionResult> {
  try {
    const result = await callGrowwLensMcpTool(actionToolNames[action], { payload });
    const output = readStructuredContent(result);
    if (!output || !isWorkflowActionResult(output, action)) {
      return {
        action,
        status: "failed",
        message: "The MCP service returned an invalid action result.",
      };
    }
    return output;
  } catch {
    return {
      action,
      status: "failed",
      message: "The secure MCP service did not complete this action. Check its status before retrying.",
    };
  }
}

function readStructuredContent(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  if (isRecord(value.structuredContent)) return value.structuredContent;
  if (!Array.isArray(value.content)) return null;
  const text = value.content.find(
    (item) => isRecord(item) && item.type === "text" && typeof item.text === "string",
  );
  if (!isRecord(text) || typeof text.text !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(text.text);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isWorkflowActionResult(
  value: Record<string, unknown>,
  action: WorkflowAction,
): value is Record<string, unknown> & WorkflowActionResult {
  return (
    value.action === action &&
    (value.status === "running" || value.status === "success" || value.status === "failed") &&
    typeof value.message === "string" &&
    (value.url === undefined || typeof value.url === "string")
  );
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

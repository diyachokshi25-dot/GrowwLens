import type { ReviewQuote } from "./review-intelligence";
import { countPulseWords, type ProductDrafts } from "./product-outputs";

export type WorkflowPayload = {
  runId: string;
  date: string;
  topThemes: string[];
  weeklyPulse: ProductDrafts["weeklyPulse"];
  identifiedFeeIssue: string;
  feeExplanation: string[];
  sourceLinks: ProductDrafts["feeExplainer"]["sourceLinks"];
  lastChecked: string;
  gmail: {
    recipient: string;
    subject: string;
    body: string;
  };
};

export type WorkflowAction = "notion" | "gmail";
export type WorkflowActionState = "pending" | "running" | "success" | "failed";

export type WorkflowActionResult = {
  action: WorkflowAction;
  status: WorkflowActionState;
  message: string;
  url?: string;
};

export function isWorkflowPayload(value: unknown): value is WorkflowPayload {
  if (!isRecord(value)) return false;
  if (
    typeof value.runId !== "string" ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.runId) ||
    !isDate(value.date) ||
    !isStringArray(value.topThemes, 3, 3, 200) ||
    !isWeeklyPulse(value.weeklyPulse) ||
    typeof value.identifiedFeeIssue !== "string" ||
    value.identifiedFeeIssue.trim().length === 0 ||
    value.identifiedFeeIssue.length > 1_000 ||
    !isStringArray(value.feeExplanation, 1, 6, 1_000) ||
    !Array.isArray(value.sourceLinks) ||
    value.sourceLinks.length !== 2 ||
    !value.sourceLinks.every(isSourceLink) ||
    !isDate(value.lastChecked) ||
    !isRecord(value.gmail) ||
    typeof value.gmail.recipient !== "string" ||
    typeof value.gmail.subject !== "string" ||
    typeof value.gmail.body !== "string"
  ) {
    return false;
  }

  return (
    value.gmail.recipient.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.gmail.recipient) &&
    value.gmail.subject.trim().length > 0 &&
    value.gmail.subject.length <= 250 &&
    !/[\r\n]/.test(value.gmail.subject) &&
    value.gmail.body.trim().length > 0 &&
    value.gmail.body.length <= 20_000
  );
}

function isWeeklyPulse(value: unknown): value is ProductDrafts["weeklyPulse"] {
  if (
    !isRecord(value) ||
    typeof value.summary !== "string" ||
    value.summary.trim().length === 0 ||
    value.summary.length > 2_000 ||
    typeof value.keyObservation !== "string" ||
    value.keyObservation.trim().length === 0 ||
    value.keyObservation.length > 1_000 ||
    !isStringArray(value.topThemes, 3, 3, 200) ||
    !Array.isArray(value.supportingQuotes) ||
    value.supportingQuotes.length !== 3 ||
    !value.supportingQuotes.every(isReviewQuote) ||
    !isStringArray(value.actionIdeas, 3, 3, 500)
  ) {
    return false;
  }
  const pulse: ProductDrafts["weeklyPulse"] = {
    summary: value.summary,
    topThemes: value.topThemes,
    supportingQuotes: value.supportingQuotes,
    keyObservation: value.keyObservation,
    actionIdeas: value.actionIdeas,
  };
  return countPulseWords(pulse) <= 250;
}

export function isWorkflowAction(value: unknown): value is WorkflowAction {
  return value === "notion" || value === "gmail";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(
  value: unknown,
  minItems: number,
  maxItems: number,
  maxCharacters: number,
): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= minItems &&
    value.length <= maxItems &&
    value.every(
      (item) =>
        typeof item === "string" &&
        item.trim().length > 0 &&
        item.length <= maxCharacters,
    )
  );
}

function isReviewQuote(value: unknown): value is ReviewQuote {
  return (
    isRecord(value) &&
    typeof value.theme === "string" &&
    value.theme.trim().length > 0 &&
    value.theme.length <= 200 &&
    typeof value.text === "string" &&
    value.text.trim().length > 0 &&
    value.text.length <= 1_000 &&
    isDate(value.date) &&
    typeof value.platform === "string" &&
    value.platform.trim().length > 0 &&
    value.platform.length <= 100 &&
    (value.rating === null ||
      (typeof value.rating === "number" && Number.isFinite(value.rating)))
  );
}

function isSourceLink(
  value: unknown,
): value is ProductDrafts["feeExplainer"]["sourceLinks"][number] {
  if (
    !isRecord(value) ||
    typeof value.label !== "string" ||
    value.label.trim().length === 0 ||
    value.label.length > 200 ||
    typeof value.url !== "string"
  ) {
    return false;
  }
  try {
    const url = new URL(value.url);
    return url.protocol === "https:" && url.hostname === "groww.in";
  } catch {
    return false;
  }
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

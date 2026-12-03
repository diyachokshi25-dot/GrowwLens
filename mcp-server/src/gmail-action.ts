import { google } from "googleapis";
import type { WorkflowPayload } from "./workflow-schema.js";

export async function createGmailDraft(
  payload: WorkflowPayload,
): Promise<{ externalId: string; url: string; message: string }> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Gmail is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN.",
    );
  }

  const messageId = `growwlens.${payload.runId}@growwlens.local`;
  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });
  const gmail = google.gmail({ version: "v1", auth });

  const existing = await findDraft(gmail, messageId);
  if (existing) {
    return {
      externalId: existing,
      url: "https://mail.google.com/mail/u/0/#drafts",
      message: "A Gmail draft for this weekly run already exists.",
    };
  }

  try {
    const response = await gmail.users.drafts.create({
      userId: "me",
      requestBody: {
        message: {
          raw: buildRawMessage(
            payload.gmail.recipient,
            payload.gmail.subject,
            payload.gmail.body,
            messageId,
          ),
        },
      },
    });
    const draftId = response.data.id;
    if (!draftId) throw new Error("Gmail did not return a draft ID.");
    return {
      externalId: draftId,
      url: "https://mail.google.com/mail/u/0/#drafts",
      message: "Saved a new message in Gmail Drafts. It was not sent.",
    };
  } catch (error) {
    const createdDuringRetry = await findDraft(gmail, messageId).catch(() => null);
    if (createdDuringRetry) {
      return {
        externalId: createdDuringRetry,
        url: "https://mail.google.com/mail/u/0/#drafts",
        message: "The Gmail draft was created and recovered after a network interruption.",
      };
    }
    throw error;
  }
}

async function findDraft(
  gmail: ReturnType<typeof google.gmail>,
  messageId: string,
): Promise<string | null> {
  const response = await gmail.users.drafts.list({
    userId: "me",
    q: `rfc822msgid:<${messageId}>`,
    maxResults: 10,
  });
  return response.data.drafts?.[0]?.id ?? null;
}

function buildRawMessage(
  recipient: string,
  subject: string,
  body: string,
  messageId: string,
): string {
  const boundary = `growwlens-${messageId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`;
  const plainBody = wrapBase64(Buffer.from(body, "utf8").toString("base64"));
  const htmlBody = wrapBase64(Buffer.from(bodyToHtml(body), "utf8").toString("base64"));
  const raw = [
    `To: ${recipient}`,
    `Subject: ${encodedSubject}`,
    `Message-ID: <${messageId}>`,
    `X-GrowwLens-Run-ID: ${messageId.split("@")[0]}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    plainBody,
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    htmlBody,
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return Buffer.from(raw, "utf8").toString("base64url");
}

function wrapBase64(value: string): string {
  return value.match(/.{1,76}/g)?.join("\r\n") ?? "";
}

function bodyToHtml(body: string): string {
  const paragraphs = body
    .split(/\r?\n/)
    .map((line) => (line ? escapeHtml(line) : "&nbsp;"))
    .join("<br>");
  return `<div style="font-family:Arial,sans-serif;line-height:1.55">${paragraphs}</div>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

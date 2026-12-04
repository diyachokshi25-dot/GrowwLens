import { google } from "googleapis";
import type { WorkflowPayload } from "./workflow-schema.js";

type GmailSendTransport = {
  findSentMessage: (messageId: string) => Promise<string | null>;
  sendMessage: (raw: string) => Promise<string | null>;
};

const SENT_URL = "https://mail.google.com/mail/u/0/#sent";

export async function sendGmailMessage(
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

  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });
  const gmail = google.gmail({ version: "v1", auth });

  return sendGmailMessageWithTransport(payload, {
    findSentMessage: async (messageId) => {
      const response = await gmail.users.messages.list({
        userId: "me",
        q: `rfc822msgid:<${messageId}>`,
        labelIds: ["SENT"],
        maxResults: 10,
      });
      return response.data.messages?.find((message) => message.id)?.id ?? null;
    },
    sendMessage: async (raw) => {
      const response = await gmail.users.messages.send({
        userId: "me",
        requestBody: { raw },
      });
      return response.data.id ?? null;
    },
  });
}

export async function sendGmailMessageWithTransport(
  payload: WorkflowPayload,
  transport: GmailSendTransport,
): Promise<{ externalId: string; url: string; message: string }> {
  const messageId = `growwlens.${payload.runId}@growwlens.local`;
  const urlForMessage = (id: string) => `${SENT_URL}/${encodeURIComponent(id)}`;
  const alreadySentId = await transport.findSentMessage(messageId);
  if (alreadySentId) {
    return {
      externalId: alreadySentId,
      url: urlForMessage(alreadySentId),
      message: "This email was already sent for the approved weekly run.",
    };
  }

  try {
    const externalId = await transport.sendMessage(
      buildRawMessage(
        payload.gmail.recipient,
        payload.gmail.subject,
        payload.gmail.body,
        messageId,
      ),
    );
    if (!externalId) throw new Error("Gmail did not return a sent message ID.");
    return {
      externalId,
      url: urlForMessage(externalId),
      message: "Email sent from the connected Gmail account.",
    };
  } catch (sendError) {
    let recoveredId: string | null;
    try {
      recoveredId = await transport.findSentMessage(messageId);
    } catch (verificationError) {
      throw new Error(
        "Gmail's send outcome is uncertain. Check the Sent folder before retrying.",
        { cause: verificationError },
      );
    }

    if (recoveredId) {
      return {
        externalId: recoveredId,
        url: urlForMessage(recoveredId),
        message: "The email was sent and recovered after a network interruption.",
      };
    }
    throw sendError;
  }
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
    .map((line) => (line ? textToHtml(line) : "&nbsp;"))
    .join("<br>");
  return `<div style="font-family:Arial,sans-serif;line-height:1.55;overflow-wrap:anywhere;word-break:break-word">${paragraphs}</div>`;
}

function textToHtml(value: string): string {
  return value
    .split(/(https?:\/\/[^\s<>"']+)/gi)
    .map((part, index) => {
      if (index % 2 === 0) return escapeHtml(part);
      const trailing = part.match(/[),.!?;:]+$/)?.[0] ?? "";
      const url = part.slice(0, part.length - trailing.length);
      if (!url) return escapeHtml(part);
      return `<a href="${escapeHtml(url)}" style="overflow-wrap:anywhere;word-break:break-all;color:#176b4a">${escapeHtml(url)}</a>${escapeHtml(trailing)}`;
    })
    .join("");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

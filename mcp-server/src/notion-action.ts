import { Client as NotionClient } from "@notionhq/client";
import type { BlockObjectRequest } from "@notionhq/client";
import type { WorkflowPayload } from "./workflow-schema.js";

const LOG_PAGE_TITLE = "GrowwLens — Weekly Product Pulse Log";
const NOTION_VERSION = "2025-09-03";

export async function appendNotionEntry(
  payload: WorkflowPayload,
): Promise<{ externalId: string; url: string; message: string }> {
  const token = process.env.NOTION_API_KEY;
  const pageId = process.env.NOTION_PAGE_ID;
  if (!token || !pageId) {
    throw new Error("Notion is not configured. Set NOTION_API_KEY and NOTION_PAGE_ID.");
  }

  const notion = new NotionClient({
    auth: token,
    notionVersion: NOTION_VERSION,
    timeoutMs: 15_000,
  });
  const page = await notion.pages.retrieve({ page_id: pageId });
  const title = getPageTitle(page);
  if (title !== LOG_PAGE_TITLE) {
    throw new Error(`The configured Notion page must be titled "${LOG_PAGE_TITLE}".`);
  }

  const marker = `GrowwLens run reference: ${payload.runId}`;
  const existing = await findRunMarker(notion, pageId, marker);
  if (existing) {
    return {
      externalId: existing,
      url: getPageUrl(page),
      message: "This weekly entry already exists in Notion.",
    };
  }

  const response = await notion.blocks.children.append({
    block_id: pageId,
    children: buildNotionBlocks(payload, marker),
  });
  const firstBlock = response.results[0];
  if (!firstBlock || !("id" in firstBlock)) {
    throw new Error("Notion did not return the appended entry.");
  }

  return {
    externalId: firstBlock.id,
    url: getPageUrl(page),
    message: "Weekly Product Pulse appended to Notion.",
  };
}

async function findRunMarker(
  notion: NotionClient,
  pageId: string,
  marker: string,
): Promise<string | null> {
  let startCursor: string | undefined;
  do {
    const page = await notion.blocks.children.list({
      block_id: pageId,
      page_size: 100,
      ...(startCursor ? { start_cursor: startCursor } : {}),
    });
    for (const block of page.results) {
      if (getBlockText(block).includes(marker)) return block.id;
    }
    startCursor = page.has_more ? page.next_cursor ?? undefined : undefined;
  } while (startCursor);
  return null;
}

function getPageTitle(page: unknown): string | null {
  if (!isRecord(page) || !isRecord(page.properties)) return null;
  for (const property of Object.values(page.properties)) {
    if (!isRecord(property) || property.type !== "title" || !Array.isArray(property.title)) {
      continue;
    }
    return property.title
      .map((item) => (isRecord(item) && typeof item.plain_text === "string" ? item.plain_text : ""))
      .join("");
  }
  return null;
}

function getPageUrl(page: unknown): string {
  return isRecord(page) && typeof page.url === "string"
    ? page.url
    : `https://www.notion.so/${process.env.NOTION_PAGE_ID?.replace(/-/g, "") ?? ""}`;
}

function getBlockText(block: unknown): string {
  if (!isRecord(block) || typeof block.type !== "string" || !isRecord(block[block.type])) {
    return "";
  }
  const body = block[block.type];
  if (!isRecord(body) || !Array.isArray(body.rich_text)) return "";
  return body.rich_text
    .map((item) => (isRecord(item) && typeof item.plain_text === "string" ? item.plain_text : ""))
    .join("");
}

function richText(content: string, url?: string) {
  return [
    {
      type: "text" as const,
      text: {
        content,
        ...(url ? { link: { url } } : {}),
      },
    },
  ];
}

function paragraph(content: string, color?: "gray") {
  return {
    type: "paragraph" as const,
    paragraph: {
      rich_text: richText(content),
      ...(color ? { color } : {}),
    },
  };
}

function heading(content: string): BlockObjectRequest {
  return { type: "heading_3", heading_3: { rich_text: richText(content) } };
}

function buildNotionBlocks(payload: WorkflowPayload, marker: string): BlockObjectRequest[] {
  return [
    { type: "heading_2", heading_2: { rich_text: richText(`Weekly Product Pulse — ${payload.date}`) } },
    paragraph(`Date: ${payload.date}`),
    heading("Top 3 themes"),
    ...payload.topThemes.map((theme) => ({
      type: "bulleted_list_item" as const,
      bulleted_list_item: { rich_text: richText(theme) },
    })),
    heading("Weekly Product Pulse"),
    paragraph(payload.weeklyPulse.summary),
    paragraph(`Key observation: ${payload.weeklyPulse.keyObservation}`),
    heading("Product action ideas"),
    ...payload.weeklyPulse.actionIdeas.map((idea) => ({
      type: "numbered_list_item" as const,
      numbered_list_item: { rich_text: richText(idea) },
    })),
    heading("Supporting customer quotes"),
    ...payload.weeklyPulse.supportingQuotes.map((quote) => ({
      type: "quote" as const,
      quote: {
        rich_text: richText(`“${quote.text}” — ${quote.theme} · ${quote.date}`),
      },
    })),
    heading("Identified fee issue"),
    paragraph(payload.identifiedFeeIssue),
    heading("Fee explanation"),
    ...payload.feeExplanation.map((bullet) => ({
      type: "bulleted_list_item" as const,
      bulleted_list_item: { rich_text: richText(bullet) },
    })),
    heading("Official sources"),
    ...payload.sourceLinks.map((source) => ({
      type: "bulleted_list_item" as const,
      bulleted_list_item: {
        rich_text: [
          ...richText(`${source.label}: `),
          ...richText(source.url, source.url),
        ],
      },
    })),
    paragraph(`Last checked: ${payload.lastChecked}`),
    paragraph(marker, "gray"),
    { type: "divider", divider: {} },
  ];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

import * as z from "zod/v4";

const reviewQuoteSchema = z.object({
  theme: z.string().min(1).max(200),
  rating: z.number().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  platform: z.string().min(1).max(100),
  text: z.string().min(1).max(1_000),
});

const sourceLinkSchema = z.object({
  label: z.string().min(1).max(200),
  url: z.string().url().refine((value) => new URL(value).hostname === "groww.in"),
});
const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  });

export const workflowPayloadSchema = z.object({
  runId: z.string().uuid(),
  date: isoDateSchema,
  topThemes: z.array(z.string().min(1).max(200)).length(3),
  weeklyPulse: z.object({
    summary: z.string().min(1).max(2_000),
    topThemes: z.array(z.string().min(1).max(200)).length(3),
    supportingQuotes: z.array(reviewQuoteSchema).length(3),
    keyObservation: z.string().min(1).max(1_000),
    actionIdeas: z.array(z.string().min(1).max(500)).length(3),
  }),
  identifiedFeeIssue: z.string().min(1).max(1_000),
  feeExplanation: z.array(z.string().min(1).max(1_000)).min(1).max(6),
  sourceLinks: z.array(sourceLinkSchema).length(2),
  lastChecked: isoDateSchema,
  gmail: z.object({
    recipient: z.string().email().max(254),
    subject: z.string().min(1).max(250).refine((value) => !/[\r\n]/.test(value)),
    body: z.string().min(1).max(20_000),
  }),
});

export type WorkflowPayload = z.infer<typeof workflowPayloadSchema>;
export type WorkflowAction = "notion" | "gmail";
export type ActionState = "running" | "success" | "failed";

export const workflowRunIdSchema = z.string().uuid();

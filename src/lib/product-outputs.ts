import type { ReviewIntelligence, ReviewQuote } from "./review-intelligence";
import type { ReviewRow } from "./review-intelligence";
import { buildReviewExplorerRows } from "./review-exploration";

export type ProductDrafts = {
  weeklyPulse: {
    summary: string;
    topThemes: string[];
    supportingQuotes: ReviewQuote[];
    keyObservation: string;
    actionIdeas: string[];
  };
  feeExplainer: {
    bullets: string[];
    lastChecked: string;
    sourceLinks: Array<{ label: string; url: string }>;
  };
};

export const OFFICIAL_SOURCES = [
  {
    label: "Groww pricing and charges",
    url: "https://groww.in/pricing",
  },
  {
    label: "Groww brokerage calculator",
    url: "https://groww.in/calculators/brokerage-calculator",
  },
] as const;

const ACTION_IDEAS_BY_THEME: Record<string, string> = {
  "Investment products & portfolio":
    "Check portfolio and NAV refresh cases against source values; document when figures update and add monitoring for mismatches.",
  "Trading & order execution":
    "Review order-execution reports alongside affected instruments, order types, and timestamps; make failure reasons and incident updates easier to find.",
  "Customer support & account operations":
    "Audit support hand-offs for trading and money-movement issues; track first response and resolution time by issue type.",
  "Fee & charge clarity":
    "Review the sell and order-confirmation flow to verify itemized charges are visible before customers confirm.",
  "App reliability & performance":
    "Group reproducible failures by app version, device, and time; prioritize issues affecting the current review window.",
};

export function isProductDrafts(value: unknown): value is ProductDrafts {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const result = value as Record<string, unknown>;
  const weeklyPulse = result.weeklyPulse;
  const feeExplainer = result.feeExplainer;
  if (
    typeof weeklyPulse !== "object" ||
    weeklyPulse === null ||
    Array.isArray(weeklyPulse) ||
    typeof feeExplainer !== "object" ||
    feeExplainer === null ||
    Array.isArray(feeExplainer)
  ) {
    return false;
  }
  const pulse = weeklyPulse as Record<string, unknown>;
  const explainer = feeExplainer as Record<string, unknown>;
  return (
    typeof pulse.summary === "string" &&
    typeof pulse.keyObservation === "string" &&
    Array.isArray(pulse.topThemes) &&
    pulse.topThemes.every((theme) => typeof theme === "string") &&
    Array.isArray(pulse.supportingQuotes) &&
    pulse.supportingQuotes.every(
      (quote) =>
        typeof quote === "object" &&
        quote !== null &&
        !Array.isArray(quote) &&
        "text" in quote &&
        typeof quote.text === "string",
    ) &&
    Array.isArray(pulse.actionIdeas) &&
    pulse.actionIdeas.every((idea) => typeof idea === "string") &&
    Array.isArray(explainer.bullets) &&
    explainer.bullets.every((bullet) => typeof bullet === "string") &&
    typeof explainer.lastChecked === "string" &&
    Array.isArray(explainer.sourceLinks) &&
    explainer.sourceLinks.every(
      (source) =>
        typeof source === "object" &&
        source !== null &&
        !Array.isArray(source) &&
        "label" in source &&
        "url" in source &&
        typeof source.label === "string" &&
        typeof source.url === "string",
    )
  );
}

function compactQuote(quote: ReviewQuote): ReviewQuote {
  const words = quote.text.split(/\s+/);
  return words.length > 18
    ? { ...quote, text: `${words.slice(0, 17).join(" ")}...` }
    : quote;
}

export function countPulseWords(pulse: ProductDrafts["weeklyPulse"]): number {
  const content = [
    pulse.summary,
    ...pulse.topThemes,
    ...pulse.supportingQuotes.map((quote) => quote.text),
    pulse.keyObservation,
    ...pulse.actionIdeas,
  ].join(" ");
  return content.trim().split(/\s+/).filter(Boolean).length;
}

function buildSupportingQuotes(
  report: ReviewIntelligence,
  preferredQuotes: ReviewQuote[],
  rawReviews?: ReviewRow[],
): ReviewQuote[] {
  const reviewRows = rawReviews ? buildReviewExplorerRows(rawReviews, report.dateRange) : [];
  return report.topThemes.filter((theme) => theme.count > 0).slice(0, 3).flatMap((theme) => {
    const preferred = preferredQuotes.find((quote) => quote.theme === theme.name);
    if (preferred) return [compactQuote(preferred)];

    const review = reviewRows.find((row) => row.theme === theme.name && (row.title || row.text));
    if (!review) return [];
    return [compactQuote({
      theme: review.theme,
      rating: review.rating,
      date: review.date,
      platform: review.platform,
      text: [review.title, review.text].filter(Boolean).join(" "),
    })];
  });
}

export function completePulseQuotes(
  drafts: ProductDrafts,
  report: ReviewIntelligence,
  rawReviews?: ReviewRow[],
): ProductDrafts {
  return {
    ...drafts,
    weeklyPulse: {
      ...drafts.weeklyPulse,
      supportingQuotes: buildSupportingQuotes(
        report,
        drafts.weeklyPulse.supportingQuotes,
        rawReviews,
      ),
    },
  };
}

export function buildTemplateDraft(
  report: ReviewIntelligence,
  checkedAt = new Date().toISOString().slice(0, 10),
  rawReviews?: ReviewRow[],
): ProductDrafts {
  const themeLabels = report.topThemes.map(
    (theme) => `${theme.name} (${theme.count} reviews)`,
  );
  const [first, second, third] = report.topThemes;

  return {
    weeklyPulse: {
      summary: `Across the 12-week review window (${report.dateRange.from} to ${report.dateRange.to}), ${report.totalReviews.toLocaleString("en-IN")} Groww reviews were analyzed. The largest tracked themes were ${first?.name ?? "product feedback"} (${first?.count ?? 0}), ${second?.name ?? "product feedback"} (${second?.count ?? 0}), and ${third?.name ?? "product feedback"} (${third?.count ?? 0}). Theme counts are keyword matches, not sentiment rates.`,
      topThemes: themeLabels,
      supportingQuotes: buildSupportingQuotes(report, report.quotes, rawReviews),
      keyObservation: `${report.unclassifiedCount.toLocaleString("en-IN")} reviews did not match the five specific theme vocabularies. Separately, ${report.feeIssue.clarityCandidateCount} reviews combine charge mentions with clarity cues; ${report.feeIssue.sellSideCandidateCount} also mention a sell or order context. This is a focused signal, not a confirmed single-cause trend.`,
      actionIdeas: report.topThemes.map(
        ({ name }) =>
          ACTION_IDEAS_BY_THEME[name] ??
          `Review recent ${name.toLowerCase()} cases with Product and Support and prioritize one testable improvement.`,
      ),
    },
    feeExplainer: {
      bullets: [
        "A depository participant (DP) charge is separate from brokerage; Groww's pricing page lists DP charges per sell transaction.",
        "An equity trade may include brokerage, DP charges, STT, stamp duty, exchange transaction charges, SEBI turnover charges, and GST, subject to the applicable transaction rules.",
        "Groww's brokerage calculator separates Groww charges from non-Groww charges and lists items such as STT, exchange charges, SEBI fees, GST, and stamp duty.",
        "The calculator describes its totals as tentative and directs customers to the contract note for exact charges.",
        "For a specific sell transaction, compare its contract note with the published pricing and calculator; do not infer one fixed DP amount from this review signal.",
      ],
      lastChecked: checkedAt,
      sourceLinks: OFFICIAL_SOURCES.map((source) => ({ ...source })),
    },
  };
}

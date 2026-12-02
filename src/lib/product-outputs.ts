import type { ReviewIntelligence, ReviewQuote } from "./review-intelligence";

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

export function buildTemplateDraft(
  report: ReviewIntelligence,
  checkedAt = new Date().toISOString().slice(0, 10),
): ProductDrafts {
  const themeLabels = report.topThemes.map(
    (theme) => `${theme.name} (${theme.count} reviews)`,
  );
  const [first, second, third] = report.topThemes;

  return {
    weeklyPulse: {
      summary: `Across the 12-week review window (${report.dateRange.from} to ${report.dateRange.to}), ${report.totalReviews.toLocaleString("en-IN")} Groww reviews were analyzed. The largest tracked themes were ${first?.name ?? "product feedback"} (${first?.count ?? 0}), ${second?.name ?? "product feedback"} (${second?.count ?? 0}), and ${third?.name ?? "product feedback"} (${third?.count ?? 0}). Theme counts are keyword matches, not sentiment rates.`,
      topThemes: themeLabels,
      supportingQuotes: report.quotes.slice(0, 3).map(compactQuote),
      keyObservation: `${report.unclassifiedCount.toLocaleString("en-IN")} reviews did not match the five specific theme vocabularies. Separately, ${report.feeIssue.clarityCandidateCount} reviews combine charge mentions with clarity cues; ${report.feeIssue.sellSideCandidateCount} also mention a sell or order context. This is a focused signal, not a confirmed single-cause trend.`,
      actionIdeas: [
        "Check portfolio and NAV refresh cases against source values; document when figures update and add monitoring for mismatches.",
        "Review order-execution reports alongside affected instruments, order types, and timestamps; make failure reasons and incident updates easier to find.",
        "Audit support hand-offs for trading and money-movement issues; track first response and resolution time by issue type.",
      ],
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

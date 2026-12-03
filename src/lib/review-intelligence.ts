export type ReviewRow = Record<string, unknown>;

export type ReviewQuote = {
  theme: string;
  rating: number | null;
  date: string;
  platform: string;
  text: string;
};

export type ReviewTheme = {
  name: string;
  count: number;
  sharePct: number;
};

export type ReviewIntelligence = {
  totalReviews: number;
  dateRange: { from: string; to: string };
  themes: ReviewTheme[];
  topThemes: ReviewTheme[];
  quotes: ReviewQuote[];
  unclassifiedCount: number;
  feeIssue: {
    title: string;
    feeMentionCount: number;
    clarityCandidateCount: number;
    sellSideCandidateCount: number;
    evidence: ReviewQuote | null;
    caveat: string;
  };
};

const THEME_RULES: Array<{ name: string; terms: string[] }> = [
  {
    name: "Fee & charge clarity",
    terms: [
      "brokerage", "dp charge", "exit load", "expense ratio", "platform charge",
      "transaction charge", "maintenance charge", "stamp duty", "gst", "amc",
      "fees", "fee", "charges", "charge",
    ],
  },
  {
    name: "App reliability & performance",
    terms: [
      "crash", "crashing", "freeze", "frozen", "slow", "lag", "lagging",
      "hang", "hanging", "unresponsive", "not working", "not opening", "stuck",
      "glitch", "server error",
    ],
  },
  {
    name: "Customer support & account operations",
    terms: [
      "customer support", "customer care", "support team", "support",
      "complaint", "refund", "withdrawal", "withdraw", "deposit", "add money",
      "bank transfer", "kyc", "verification", "ticket",
    ],
  },
  {
    name: "Trading & order execution",
    terms: [
      "order execution", "order not", "orders not", "order get", "order placed",
      "order failed", "order execute", "trade execution", "intraday", "f&o",
      "futures", "options", "option chain", "stop loss", "buy order",
      "sell order", "trading",
    ],
  },
  {
    name: "Investment products & portfolio",
    terms: [
      "mutual fund", "sip", "portfolio", "nav", "redemption", "redeem",
      "bond", "watchlist", "stock", "investment", "fund", "share",
    ],
  },
];

const FEE_TERMS = [
  "brokerage", "dp charge", "exit load", "expense ratio", "platform charge",
  "transaction charge", "maintenance charge", "stamp duty", "gst", "amc",
  "fees", "fee", "charges", "charge",
];

const FEE_CLARITY_TERMS = [
  "hidden charge", "hidden charges", "not clearly displayed",
  "not clearly shown", "not showing", "not shown", "not displayed",
  "not explained", "unclear", "confusing", "confused", "complete brokerage",
  "total deductions", "full charges", "full charge", "without hidden charges",
  "before confirming", "before confirmation",
];

const SELL_SIDE_TERMS = [
  "sell", "selling", "sale", "order", "contract note", "buy sell", "buy/sell",
];

const DAY_MS = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 84;

function value(row: ReviewRow, key: string): string {
  return getReviewField(row, key).trim();
}

export function getReviewField(row: ReviewRow, key: string): string {
  const found = Object.entries(row).find(
    ([name]) => name.trim().toLowerCase() === key.trim().toLowerCase(),
  );
  return String(found?.[1] ?? "");
}

function hasAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(term));
}

function parseRating(raw: string): number | null {
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

export function getReviewRating(row: ReviewRow): number | null {
  return parseRating(value(row, "rating"));
}

function shortDate(raw: string): string {
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw.slice(0, 10) : parsed.toISOString().slice(0, 10);
}

export function getReviewDate(row: ReviewRow): string | null {
  const raw = value(row, "review_date");
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
}

function reviewText(row: ReviewRow): string {
  return [value(row, "review_title"), value(row, "review_text")]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function findTheme(lowerText: string): string | null {
  return THEME_RULES.find(({ terms }) => hasAny(lowerText, terms))?.name ?? null;
}

export function getReviewTheme(row: ReviewRow): string | null {
  return findTheme(reviewText(row).toLowerCase());
}

function makeQuote(row: ReviewRow, theme: string, text: string): ReviewQuote {
  return {
    theme,
    rating: parseRating(value(row, "rating")),
    date: shortDate(value(row, "review_date")),
    platform: value(row, "platform") || "Review",
    text: text.length > 360 ? `${text.slice(0, 357).trimEnd()}...` : text,
  };
}

export function getRecentReviewRows(rows: ReviewRow[]): ReviewRow[] {
  const datedRows = rows
    .map((row) => ({ row, date: Date.parse(value(row, "review_date")) }))
    .filter((entry) => Number.isFinite(entry.date));

  if (datedRows.length === 0) {
    throw new Error("No valid review_date values were found in the CSV.");
  }

  const latestDate = Math.max(...datedRows.map((entry) => entry.date));
  const earliestAllowed = latestDate - WINDOW_DAYS * DAY_MS;
  const recentRows = datedRows.filter((entry) => entry.date >= earliestAllowed);
  if (recentRows.length === 0) {
    throw new Error("No reviews were found in the latest 12 weeks of the CSV.");
  }
  return recentRows.map(({ row }) => row);
}

export function analyzeReviews(rows: ReviewRow[]): ReviewIntelligence {
  const recentRows = getRecentReviewRows(rows);
  const recentDates = recentRows.map((row) => Date.parse(value(row, "review_date")));
  const latestDate = Math.max(...recentDates);

  const counts = new Map(THEME_RULES.map(({ name }) => [name, 0]));
  const themeReviews = new Map(THEME_RULES.map(({ name }) => [name, [] as ReviewQuote[]]));
  const feeClarityCandidates: Array<{ row: ReviewRow; text: string }> = [];
  const sellSideCandidates: Array<{ row: ReviewRow; text: string }> = [];
  let feeMentionCount = 0;
  let unclassifiedCount = 0;

  for (const row of recentRows) {
    const text = reviewText(row);
    const lowerText = text.toLowerCase();
    const theme = findTheme(lowerText);
    const feeMention = hasAny(lowerText, FEE_TERMS);
    const feeClarity = feeMention && hasAny(lowerText, FEE_CLARITY_TERMS);
    const sellSideContext = feeClarity && hasAny(lowerText, SELL_SIDE_TERMS);

    if (feeMention) feeMentionCount += 1;
    if (feeClarity) feeClarityCandidates.push({ row, text });
    if (sellSideContext) sellSideCandidates.push({ row, text });

    if (!theme) {
      unclassifiedCount += 1;
      continue;
    }

    counts.set(theme, (counts.get(theme) ?? 0) + 1);
    const rating = parseRating(value(row, "rating"));
    if (text.length >= 35 && (rating === null || rating <= 3)) {
      themeReviews.get(theme)?.push(makeQuote(row, theme, text));
    }
  }

  const totalReviews = recentRows.length;
  const themes = THEME_RULES.map(({ name }) => ({
    name,
    count: counts.get(name) ?? 0,
    sharePct: Number((((counts.get(name) ?? 0) / totalReviews) * 100).toFixed(1)),
  })).sort((a, b) => b.count - a.count);
  const topThemes = themes.slice(0, 3);
  const quotes = topThemes.flatMap(({ name }) => {
    const candidates = themeReviews.get(name) ?? [];
    candidates.sort((a, b) => {
      const byRating = (a.rating ?? 6) - (b.rating ?? 6);
      return byRating || b.text.length - a.text.length;
    });
    return candidates.slice(0, 1);
  });

  const evidenceCandidate = sellSideCandidates
    .slice()
    .sort((a, b) => b.text.length - a.text.length)[0];
  const feeIssueEvidence = evidenceCandidate
    ? makeQuote(evidenceCandidate.row, "Fee & charge clarity", evidenceCandidate.text)
    : null;

  return {
    totalReviews,
    dateRange: {
      from: new Date(Math.min(...recentDates)).toISOString().slice(0, 10),
      to: new Date(latestDate).toISOString().slice(0, 10),
    },
    themes,
    topThemes,
    quotes,
    unclassifiedCount,
    feeIssue: {
      title: "Sell-side order costs may not be fully visible before confirmation",
      feeMentionCount,
      clarityCandidateCount: feeClarityCandidates.length,
      sellSideCandidateCount: sellSideCandidates.length,
      evidence: feeIssueEvidence,
      caveat: "Keyword signals are candidates for human review, not proof that every fee complaint describes the same charge.",
    },
  };
}

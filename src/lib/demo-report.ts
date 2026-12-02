import type { ReviewIntelligence } from "./review-intelligence";

export const demoReport: ReviewIntelligence = {
  totalReviews: 5500,
  dateRange: { from: "2026-09-03", to: "2026-11-24" },
  themes: [
    { name: "Investment products & portfolio", count: 232, sharePct: 4.2 },
    { name: "Trading & order execution", count: 178, sharePct: 3.2 },
    { name: "Customer support & account operations", count: 160, sharePct: 2.9 },
    { name: "Fee & charge clarity", count: 154, sharePct: 2.8 },
    { name: "App reliability & performance", count: 144, sharePct: 2.6 },
  ],
  topThemes: [
    { name: "Investment products & portfolio", count: 232, sharePct: 4.2 },
    { name: "Trading & order execution", count: 178, sharePct: 3.2 },
    { name: "Customer support & account operations", count: 160, sharePct: 2.9 },
  ],
  quotes: [
    {
      theme: "Investment products & portfolio",
      rating: 3,
      date: "2026-11-21",
      platform: "Google Play",
      text: "looks some issue in app. calculation is mismatched in mutual funds. checked 2 times in a day and display different amount. next day after updating the NAV total was mismatched again. please check and fix it.",
    },
    {
      theme: "Trading & order execution",
      rating: 1,
      date: "2026-11-23",
      platform: "Google Play",
      text: "very worst groww,mcx 20-11-2026, silver my trading iam selling my pe option not excute,mcx technical issue,23-11-2026 same issue,huge losses my money very worst looting money groww, don't trading in groww",
    },
    {
      theme: "Customer support & account operations",
      rating: 3,
      date: "2026-11-09",
      platform: "Google Play",
      text: "customer support has gone completely unresponsive despite multiple follow-ups.",
    },
  ],
  unclassifiedCount: 4632,
  feeIssue: {
    title: "Sell-side order costs may not be fully visible before confirmation",
    feeMentionCount: 154,
    clarityCandidateCount: 12,
    sellSideCandidateCount: 4,
    evidence: {
      theme: "Fee & charge clarity",
      rating: 3,
      date: "2026-11-09",
      platform: "Google Play",
      text: "Whenever I sell stocks, the per-order charges and other deductions are not clearly displayed. Customers should be able to see the complete brokerage, transaction charges, taxes, and total deductions before confirming every order.",
    },
    caveat:
      "Keyword signals are candidates for human review, not proof that every fee complaint describes the same charge.",
  },
};

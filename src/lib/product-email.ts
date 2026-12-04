import type { ProductDrafts } from "./product-outputs";

export type ProductEmailDraft = {
  subject: string;
  body: string;
};

export function buildProductEmailDraft(
  drafts: ProductDrafts,
  identifiedFeeIssue: string,
  date = new Date().toISOString().slice(0, 10),
): ProductEmailDraft {
  const { weeklyPulse, feeExplainer } = drafts;
  const body = [
    "Hi team,",
    "",
    "WEEKLY PRODUCT PULSE",
    weeklyPulse.summary,
    "",
    "TOP THEMES",
    ...weeklyPulse.topThemes.map((theme) => `• ${theme}`),
    "",
    "CUSTOMER VOICE",
    ...weeklyPulse.supportingQuotes.flatMap((quote) => [
      `“${quote.text}”`,
      `— ${quote.theme} · ${quote.date}`,
      "",
    ]),
    "KEY OBSERVATION",
    weeklyPulse.keyObservation,
    "",
    "PRODUCT ACTION IDEAS",
    ...weeklyPulse.actionIdeas.map((idea, index) => `${index + 1}. ${idea}`),
    "",
    "CUSTOMER FEE CLARIFICATION",
    `Review signal: ${identifiedFeeIssue}`,
    ...feeExplainer.bullets.map((bullet) => `• ${bullet}`),
    "",
    "OFFICIAL SOURCES",
    ...feeExplainer.sourceLinks.map(
      (source) => `• ${source.label}: ${source.url}`,
    ),
    `Last checked: ${feeExplainer.lastChecked}`,
    "",
    "Regards,",
    "GrowwLens Product + Support",
  ];

  return {
    subject: `Weekly Product Pulse + Customer Clarification — ${date}`,
    body: body.join("\n"),
  };
}

export function buildMailtoUrl(
  recipient: string,
  subject: string,
  body: string,
): string {
  const encodedRecipient = encodeURIComponent(recipient.trim()).replace(
    /%40/gi,
    "@",
  );
  return `mailto:${encodedRecipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildGmailComposeUrl(
  recipient: string,
  subject: string,
): string {
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: recipient.trim(),
    su: subject,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

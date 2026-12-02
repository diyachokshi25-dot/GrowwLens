"use client";

import { useState, type FormEvent } from "react";
import styles from "../page.module.css";
import { WorkspaceShell } from "../workspace-shell";
import { useWorkspace } from "../workspace-provider";
import { buildTemplateDraft, countPulseWords, isProductDrafts } from "@/lib/product-outputs";
import { buildMailtoUrl, buildProductEmailDraft } from "@/lib/product-email";

const emailSectionHeadings = new Set([
  "WEEKLY PRODUCT PULSE",
  "TOP THEMES",
  "CUSTOMER VOICE",
  "KEY OBSERVATION",
  "PRODUCT ACTION IDEAS",
  "CUSTOMER FEE CLARIFICATION",
  "OFFICIAL SOURCES",
]);

function renderEmailBody(body: string) {
  return body.split("\n").map((line, index) => {
    if (!line) {
      return <div aria-hidden="true" className={styles.emailLineSpacer} key={index} />;
    }
    if (emailSectionHeadings.has(line)) {
      return <h3 className={styles.emailSectionHeading} key={index}>{line}</h3>;
    }
    if (line.startsWith("• ")) {
      const source = line.match(/^• (.*?): (https?:\/\/\S+)$/);
      return (
        <p className={styles.emailBullet} key={index}>
          <span aria-hidden="true">•</span>
          {source ? (
            <>
              {source[1]}:{" "}
              <a href={source[2]} rel="noreferrer" target="_blank">{source[2]}</a>
            </>
          ) : line.slice(2)}
        </p>
      );
    }
    if (line.startsWith("— ")) {
      return <p className={styles.emailQuoteAttribution} key={index}>{line}</p>;
    }
    return <p className={styles.emailParagraph} key={index}>{line}</p>;
  });
}

export default function OutputsPage() {
  const {
    report,
    sourceName,
    drafts,
    setDrafts,
    draftGenerator,
    setDraftGenerator,
  } = useWorkspace();
  const [aiConsent, setAiConsent] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [isEmailDialogOpen, setIsEmailDialogOpen] = useState(false);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [emailRecipient, setEmailRecipient] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [emailNotice, setEmailNotice] = useState("");

  function openEmailDialog() {
    const email = buildProductEmailDraft(drafts, report.feeIssue.title);
    setEmailSubject(email.subject);
    setEmailBody(email.body);
    setEmailRecipient("");
    setIsEditingEmail(false);
    setEmailNotice("");
    setIsEmailDialogOpen(true);
  }

  function openEmailApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    window.location.href = buildMailtoUrl(emailRecipient, emailSubject, emailBody);
    setEmailNotice("Your email app should open with this message ready to review and send.");
  }

  function createLocalDraft() {
    setDrafts(buildTemplateDraft(report));
    setDraftGenerator("template");
    setDraftError("");
  }

  async function generateWithAI() {
    setIsGenerating(true);
    setDraftError("");
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report }),
      });
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error("The generation service returned an unreadable response.");
      }

      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : `Draft generation failed (HTTP ${response.status}).`;
        throw new Error(message);
      }
      if (
        typeof payload !== "object" ||
        payload === null ||
        !("drafts" in payload) ||
        !isProductDrafts(payload.drafts)
      ) {
        throw new Error("The generation service returned an invalid draft.");
      }

      setDrafts(payload.drafts);
      setDraftGenerator("groq");
    } catch (generationError) {
      setDraftError(
        generationError instanceof Error
          ? generationError.message
          : "Draft generation failed.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <WorkspaceShell>
      <section className={`${styles.hero} ${styles.pageHero}`}>
        <div>
          <div className={styles.eyebrow}>
            <span className={styles.statusDot} />
            PRODUCT + SUPPORT OUTPUTS
          </div>
          <h1>From feedback to a useful update.</h1>
          <p className={styles.heroCopy}>
            A concise internal pulse and a source-checked fee explanation, built
            from the report you uploaded.
          </p>
        </div>
      </section>

      <div className={styles.sourceStrip}>
        <div className={styles.sourceIcon}>CSV</div>
        <div>
          <strong>{sourceName}</strong>
          <span>Drafts are based on the current review analysis</span>
        </div>
      </div>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.sectionKicker}>AI DRAFTING</span>
            <h2>Choose how to prepare the pulse</h2>
          </div>
          <span className={draftGenerator === "groq" ? styles.aiPill : styles.smallPill}>
            {draftGenerator === "groq" ? "GROQ-GENERATED" : "LOCAL TEMPLATE"}
          </span>
        </div>
        <div className={styles.draftControls}>
          <div className={styles.consentCopy}>
            <label>
              <input
                type="checkbox"
                checked={aiConsent}
                onChange={(event) => setAiConsent(event.target.checked)}
              />
              <span>
                I approve sending the review summary and selected excerpts to Groq
                to draft the product pulse.
              </span>
            </label>
            <small>
              Requires a server-side GROQ_API_KEY. The full CSV stays in your
              browser; the fee explainer uses verified source facts.
            </small>
          </div>
          <div className={styles.draftButtons}>
            <button className={styles.secondaryButton} onClick={createLocalDraft} type="button">
              Draft locally
            </button>
            <button
              className={styles.primaryButton}
              disabled={!aiConsent || isGenerating}
              onClick={generateWithAI}
              type="button"
            >
              {isGenerating ? "Generating…" : "Generate with AI"}
            </button>
          </div>
        </div>
        {draftError && (
          <div className={styles.errorBanner} role="alert">
            <span>AI draft unavailable.</span> {draftError}
          </div>
        )}
      </section>

      <div className={styles.outputsGrid}>
        <article className={styles.outputCard}>
          <div className={styles.outputTitle}>
            <span className={styles.outputIcon}>01</span>
            <div>
              <h2>Weekly internal product pulse</h2>
              <span>{countPulseWords(drafts.weeklyPulse)} / 250 words</span>
            </div>
          </div>
          <p className={styles.outputSummary}>{drafts.weeklyPulse.summary}</p>

          <div className={styles.outputSubhead}>TOP THEMES</div>
          <ul className={styles.outputThemeList}>
            {drafts.weeklyPulse.topThemes.map((theme) => <li key={theme}>{theme}</li>)}
          </ul>

          <div className={styles.observationCard}>
            <div className={styles.outputSubhead}>KEY OBSERVATION</div>
            <p className={styles.outputObservation}>{drafts.weeklyPulse.keyObservation}</p>
          </div>

          <div className={styles.outputSubhead}>PRODUCT ACTION IDEAS</div>
          <ol className={styles.outputActions}>
            {drafts.weeklyPulse.actionIdeas.map((idea) => <li key={idea}>{idea}</li>)}
          </ol>

          <details className={styles.outputDetails}>
            <summary>Show supporting customer quotes</summary>
            <div className={styles.outputQuotes}>
              {drafts.weeklyPulse.supportingQuotes.map((quote, index) => (
                <blockquote key={`${quote.theme}-${quote.date}-${index}`}>
                  “{quote.text}”
                  <cite>{quote.theme} · {quote.date}</cite>
                </blockquote>
              ))}
            </div>
          </details>
        </article>

        <article className={styles.outputCard}>
          <div className={styles.outputTitle}>
            <span className={`${styles.outputIcon} ${styles.outputIconGreen}`}>02</span>
            <div>
              <h2>Reusable customer fee explanation</h2>
              <span>Neutral · source-checked · facts-only</span>
            </div>
          </div>
          <div className={styles.feeSnippetContext}>
            <strong>From the review signal</strong>
            <span>{report.feeIssue.title}</span>
          </div>
          <ul className={styles.feeBullets}>
            {drafts.feeExplainer.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
          </ul>
          <div className={styles.sourceLinks}>
            <span className={styles.outputSubhead}>OFFICIAL SOURCES</span>
            {drafts.feeExplainer.sourceLinks.map((source) => (
              <a href={source.url} key={source.url} target="_blank" rel="noreferrer">
                {source.label}<span aria-hidden="true">↗</span>
              </a>
            ))}
          </div>
          <p className={styles.lastChecked}>Last checked: {drafts.feeExplainer.lastChecked}</p>
        </article>
      </div>

      <section className={styles.emailPanel}>
        <div>
          <span className={styles.sectionKicker}>SHARE THE UPDATE</span>
          <h2>Preview the pulse as an email</h2>
          <p>
            Review the formatted message, edit it if you like, and open it in
            your email app addressed to your chosen recipient.
          </p>
        </div>
        <button className={styles.primaryButton} onClick={openEmailDialog} type="button">
          Preview email
        </button>
      </section>

      <div className={styles.methodFooter}>
        The fee explanation is connected to the fee-clarity signal and avoids
        stating a fixed amount when charges depend on the transaction.
      </div>

      {isEmailDialogOpen && (
        <div
          className={styles.emailOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsEmailDialogOpen(false);
          }}
        >
          <section
            aria-labelledby="email-dialog-title"
            aria-modal="true"
            className={styles.emailDialog}
            onKeyDown={(event) => {
              if (event.key === "Escape") setIsEmailDialogOpen(false);
            }}
            role="dialog"
            tabIndex={-1}
          >
            <header className={styles.emailDialogHeader}>
              <div>
                <span className={styles.sectionKicker}>EMAIL PREVIEW</span>
                <h2 id="email-dialog-title">Weekly product pulse</h2>
              </div>
              <button
                aria-label="Close email preview"
                className={styles.emailCloseButton}
                onClick={() => setIsEmailDialogOpen(false)}
                type="button"
              >
                ×
              </button>
            </header>

            <form className={styles.emailForm} onSubmit={openEmailApp}>
              <label className={styles.emailField}>
                <span>To</span>
                <input
                  autoComplete="email"
                  autoFocus
                  onChange={(event) => setEmailRecipient(event.target.value)}
                  placeholder="name@example.com"
                  required
                  type="email"
                  value={emailRecipient}
                />
              </label>
              <label className={styles.emailField}>
                <span>Subject</span>
                <input
                  onChange={(event) => setEmailSubject(event.target.value)}
                  required
                  value={emailSubject}
                />
              </label>

              <div className={styles.emailModeBar}>
                <div>
                  <strong>{isEditingEmail ? "Edit the email" : "Formatted email preview"}</strong>
                  <span>{isEditingEmail ? "Change the subject or message before opening your email app." : "This is how the message is structured."}</span>
                </div>
                <button
                  className={styles.emailTextButton}
                  onClick={() => setIsEditingEmail((editing) => !editing)}
                  type="button"
                >
                  {isEditingEmail ? "Preview email" : "Edit email"}
                </button>
              </div>

              {isEditingEmail ? (
                <label className={`${styles.emailField} ${styles.emailBodyEditor}`}>
                  <span>Message</span>
                  <textarea
                    onChange={(event) => setEmailBody(event.target.value)}
                    required
                    rows={16}
                    value={emailBody}
                  />
                </label>
              ) : (
                <article className={styles.emailPreview}>
                  <div className={styles.emailPreviewBanner}>
                    <span>GROWWLENS</span>
                    <strong>Product + Support update</strong>
                  </div>
                  <div className={styles.emailPreviewContent}>
                    <div className={styles.emailSubjectLine}>{emailSubject}</div>
                    {renderEmailBody(emailBody)}
                  </div>
                  <footer className={styles.emailPreviewFooter}>
                    Prepared from the current review analysis in GrowwLens.
                  </footer>
                </article>
              )}

              <p className={styles.mailtoNote}>
                Opening your email app does not send automatically. The in-app
                preview is HTML-formatted; mailto opens a plain-text message, so
                review the result in your email app and send it there.
              </p>
              {emailNotice && <p className={styles.emailNotice} role="status">{emailNotice}</p>}

              <footer className={styles.emailDialogActions}>
                <button
                  className={styles.secondaryButton}
                  onClick={() => setIsEmailDialogOpen(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button className={styles.primaryButton} type="submit">
                  Open in email app
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}

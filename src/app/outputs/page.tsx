"use client";

import { useState, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import styles from "../page.module.css";
import { WorkspaceShell } from "../workspace-shell";
import { useWorkspace } from "../workspace-provider";
import { countPulseWords } from "@/lib/product-outputs";
import {
  buildGmailComposeUrl,
  buildMailtoUrl,
  buildProductEmailDraft,
} from "@/lib/product-email";
import { getWeeklySendRunId } from "@/lib/workflow-run-id";
import type { WorkflowPayload } from "@/lib/workflow-contract";

type GmailSendOutcome = {
  status: "running" | "success";
  message: string;
  url?: string;
};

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
          <span className={styles.emailBulletContent}>
            {source ? (
              <>
                {source[1]}:{" "}
                <a aria-label={`Open ${source[1]}`} href={source[2]} rel="noreferrer" target="_blank">
                  View source
                </a>
              </>
            ) : line.slice(2)}
          </span>
        </p>
      );
    }
    if (line.startsWith("— ")) {
      return <p className={styles.emailQuoteAttribution} key={index}>{line}</p>;
    }
    return <p className={styles.emailParagraph} key={index}>{line}</p>;
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJsonResponse(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error("The server returned an invalid response.");
  }
}

function getResponseError(value: unknown, fallback: string): string {
  return isRecord(value) && typeof value.error === "string" ? value.error : fallback;
}

export default function OutputsPage() {
  const {
    report,
    sourceName,
    drafts,
  } = useWorkspace();
  const [isEmailDialogOpen, setIsEmailDialogOpen] = useState(false);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [emailRecipient, setEmailRecipient] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [emailNotice, setEmailNotice] = useState("");
  const [isCheckingGmailSession, setIsCheckingGmailSession] = useState(false);
  const [isGmailAuthenticated, setIsGmailAuthenticated] = useState(false);
  const [gmailAccessCode, setGmailAccessCode] = useState("");
  const [gmailAuthError, setGmailAuthError] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSendConfirmationOpen, setIsSendConfirmationOpen] = useState(false);
  const [sendConfirmed, setSendConfirmed] = useState(false);
  const [isSendingGmail, setIsSendingGmail] = useState(false);
  const [gmailSendOutcome, setGmailSendOutcome] = useState<GmailSendOutcome | null>(null);
  const [gmailSendError, setGmailSendError] = useState("");
  const pulseThemes = report.topThemes.filter((theme) => theme.count > 0).slice(0, 3);

  function openEmailDialog() {
    const email = buildProductEmailDraft(
      drafts,
      report.feeIssue.title,
      new Date().toISOString().slice(0, 10),
    );
    setEmailSubject(email.subject);
    setEmailBody(email.body);
    setEmailRecipient("");
    setIsEditingEmail(false);
    setEmailNotice("");
    setGmailAccessCode("");
    setGmailAuthError("");
    setIsSendConfirmationOpen(false);
    setSendConfirmed(false);
    setGmailSendOutcome(null);
    setGmailSendError("");
    setIsEmailDialogOpen(true);
    void checkGmailSession();
  }

  function closeEmailDialog() {
    setIsEmailDialogOpen(false);
    setGmailAccessCode("");
    setIsSendConfirmationOpen(false);
    setSendConfirmed(false);
  }

  function invalidateSendConfirmation() {
    setIsSendConfirmationOpen(false);
    setSendConfirmed(false);
    setGmailSendError("");
  }

  async function checkGmailSession() {
    setIsCheckingGmailSession(true);
    setGmailAuthError("");
    try {
      const response = await fetch("/api/workflow/session", { cache: "no-store" });
      const result = await readJsonResponse(response);
      if (!response.ok) {
        throw new Error(getResponseError(result, "Could not check the GrowwLens send session."));
      }
      if (!isRecord(result) || typeof result.authenticated !== "boolean") {
        throw new Error("The server returned an invalid send-session status.");
      }
      setIsGmailAuthenticated(result.authenticated);
    } catch (error) {
      setIsGmailAuthenticated(false);
      setGmailAuthError(
        error instanceof Error ? error.message : "Could not check the GrowwLens send session.",
      );
    } finally {
      setIsCheckingGmailSession(false);
    }
  }

  async function signInForGmail() {
    if (!gmailAccessCode.trim()) {
      setGmailAuthError("Enter the GrowwLens send access code.");
      return;
    }

    setIsSigningIn(true);
    setGmailAuthError("");
    try {
      const response = await fetch("/api/workflow/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: gmailAccessCode }),
      });
      const result = await readJsonResponse(response);
      if (!response.ok) {
        throw new Error(getResponseError(result, "Could not sign in for Gmail sending."));
      }
      if (!isRecord(result) || result.authenticated !== true) {
        throw new Error("The server did not create a valid send session.");
      }
      setIsGmailAuthenticated(true);
      setGmailAccessCode("");
    } catch (error) {
      setIsGmailAuthenticated(false);
      setGmailAuthError(
        error instanceof Error ? error.message : "Could not sign in for Gmail sending.",
      );
    } finally {
      setIsSigningIn(false);
    }
  }

  function reviewGmailSend() {
    if (!isGmailAuthenticated) {
      setGmailAuthError("Sign in with the GrowwLens send access code before sending.");
      return;
    }
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRecipient.trim()) ||
      !emailSubject.trim() ||
      !emailBody.trim() ||
      /[\r\n]/.test(emailSubject)
    ) {
      setGmailSendError("Enter a valid recipient, single-line subject, and non-empty message.");
      return;
    }
    setGmailSendError("");
    setSendConfirmed(false);
    setIsSendConfirmationOpen(true);
  }

  async function sendWithGmail() {
    if (!isGmailAuthenticated || !isSendConfirmationOpen || !sendConfirmed) return;

    setIsSendingGmail(true);
    setGmailSendError("");
    const date = new Date().toISOString().slice(0, 10);

    try {
      const email = {
        recipient: emailRecipient.trim(),
        subject: emailSubject.trim(),
        body: emailBody,
      };
      const payload: WorkflowPayload = {
        runId: await getWeeklySendRunId(date, email),
        date,
        topThemes: drafts.weeklyPulse.topThemes,
        weeklyPulse: drafts.weeklyPulse,
        identifiedFeeIssue: report.feeIssue.title,
        feeExplanation: drafts.feeExplainer.bullets.slice(0, 6),
        sourceLinks: drafts.feeExplainer.sourceLinks.slice(0, 2),
        lastChecked: drafts.feeExplainer.lastChecked,
        gmail: email,
      };
      const response = await fetch("/api/workflow/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved: true, payload, actions: ["gmail"] }),
      });
      const result = await readJsonResponse(response);
      if (!response.ok) {
        if (response.status === 401) setIsGmailAuthenticated(false);
        throw new Error(getResponseError(result, "The Gmail send request failed."));
      }
      if (!isRecord(result) || !Array.isArray(result.results)) {
        throw new Error("The server returned an invalid Gmail send result.");
      }
      const gmailResult = result.results.find(
        (action): action is Record<string, unknown> =>
          isRecord(action) && action.action === "gmail",
      );
      if (
        !gmailResult ||
        (gmailResult.status !== "success" && gmailResult.status !== "running") ||
        typeof gmailResult.message !== "string"
      ) {
        throw new Error(
          isRecord(gmailResult) && typeof gmailResult.message === "string"
            ? gmailResult.message
            : "The server did not confirm the Gmail send result.",
        );
      }
      setGmailSendOutcome({
        status: gmailResult.status,
        message:
          gmailResult.status === "running"
            ? "A send for this weekly run is already in progress. Check Gmail Sent before retrying."
            : gmailResult.message,
        ...(typeof gmailResult.url === "string" ? { url: gmailResult.url } : {}),
      });
    } catch (error) {
      setGmailSendError(
        error instanceof Error ? error.message : "The Gmail send request failed.",
      );
    } finally {
      setIsSendingGmail(false);
    }
  }

  function openEmailApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    window.location.href = buildMailtoUrl(emailRecipient, emailSubject, emailBody);
    setEmailNotice("Your email app should open with this message ready to review and send.");
  }

  function openGmailCompose(event: MouseEvent<HTMLButtonElement>) {
    if (!event.currentTarget.form?.reportValidity()) return;
    if (!emailBody.trim()) {
      setEmailNotice("Add a message before opening Gmail.");
      return;
    }

    if (!navigator.clipboard?.writeText) {
      setEmailNotice(
        "Clipboard access is unavailable, so Gmail was not opened. Copy the message from the preview before opening Gmail.",
      );
      return;
    }

    let clipboardWrite: Promise<void>;
    try {
      clipboardWrite = navigator.clipboard.writeText(emailBody);
    } catch {
      setEmailNotice(
        "Clipboard access failed, so Gmail was not opened. Copy the message from the preview before opening Gmail.",
      );
      return;
    }

    const gmailWindow = window.open("about:blank", "_blank");
    if (!gmailWindow) {
      void clipboardWrite.then(
        () => setEmailNotice(
          "The message is copied, but your browser blocked the Gmail tab. Open Gmail manually and paste the message.",
        ),
        () => setEmailNotice(
          "Your browser blocked Gmail and clipboard access. Copy the message from the preview, then open Gmail manually.",
        ),
      );
      return;
    }
    gmailWindow.opener = null;

    void clipboardWrite.then(
      () => {
        gmailWindow.location.href = buildGmailComposeUrl(emailRecipient, emailSubject);
        setEmailNotice(
          "Gmail opened with the recipient and subject. The message is copied; click the message body and paste (Ctrl+V), then review and send. Nothing is sent from GrowwLens.",
        );
      },
      () => {
        gmailWindow.close();
        setEmailNotice(
          "Clipboard access was blocked, so Gmail was not opened. Copy the message from the preview before opening Gmail.",
        );
      },
    );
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

      <div className={styles.outputsGrid}>
        <article className={styles.outputCard} id="weekly-product-pulse">
          <div className={styles.outputTitle}>
            <span className={styles.outputIcon}>01</span>
            <div>
              <h2>Weekly internal product pulse</h2>
              <span>{countPulseWords(drafts.weeklyPulse)} / 250 words</span>
            </div>
          </div>
          <p className={styles.outputSummary}>{drafts.weeklyPulse.summary}</p>

          <div className={styles.pulseInsightGrid}>
            {pulseThemes.map((theme, index) => {
              const quote = drafts.weeklyPulse.supportingQuotes.find(
                (candidate) => candidate.theme === theme.name,
              );
              const action = drafts.weeklyPulse.actionIdeas[index];
              return (
                <article className={styles.pulseInsightCard} key={theme.name}>
                  <div className={styles.pulseInsightRank}>THEME {String(index + 1).padStart(2, "0")}</div>
                  <h3>{theme.name}</h3>
                  <section className={styles.pulseInsightSignal}>
                    <span>KEY OBSERVATION</span>
                    <strong>{theme.count.toLocaleString("en-IN")} reviews</strong>
                    <p>{theme.sharePct}% of the analyzed rows matched this theme in the selected period.</p>
                  </section>
                  <section className={styles.pulseInsightQuote}>
                    <span>SUPPORTING CUSTOMER QUOTE</span>
                    {quote ? (
                      <blockquote>“{quote.text}”<cite>{quote.platform} · {quote.date}</cite></blockquote>
                    ) : (
                      <p>No selected quote is available for this theme in the current report.</p>
                    )}
                  </section>
                  <section className={styles.pulseInsightAction}>
                    <span>PRODUCT ACTION</span>
                    <p>{action ?? "No product action was generated for this theme."}</p>
                  </section>
                </article>
              );
            })}
          </div>

          <div className={styles.observationCard}>
            <div className={styles.outputSubhead}>KEY OBSERVATION</div>
            <p className={styles.outputObservation}>{drafts.weeklyPulse.keyObservation}</p>
          </div>

          <p className={styles.pulseEvidenceNote}>
            Theme counts are keyword matches, not sentiment rates or proof of a trend. Actions are recommendations, not measured outcomes.
          </p>
        </article>

        <article className={styles.outputCard}>
          <div className={styles.outputTitle}>
            <span className={`${styles.outputIcon} ${styles.outputIconGreen}`}>02</span>
            <div>
              <h2>Reusable customer fee explanation</h2>
              <span>Neutral · source-checked · facts-only</span>
            </div>
          </div>
          <section className={styles.feeIssueSection}>
            <span className={styles.feeSectionLabel}>IDENTIFIED FEE CONFUSION</span>
            <h3>{report.feeIssue.title}</h3>
            <p>
              {report.feeIssue.clarityCandidateCount} reviews mention a fee and a
              clarity concern; {report.feeIssue.sellSideCandidateCount} also mention
              selling or an order.
            </p>
            {report.feeIssue.evidence && (
              <blockquote>
                “{report.feeIssue.evidence.text}”
                <cite>{report.feeIssue.evidence.platform} · {report.feeIssue.evidence.date}</cite>
              </blockquote>
            )}
            <small>{report.feeIssue.caveat}</small>
          </section>
          <section className={styles.feeExplanationSection}>
            <span className={styles.feeSectionLabel}>CUSTOMER EXPLANATION</span>
            <ul className={styles.feeBullets}>
              {drafts.feeExplainer.bullets.slice(0, 6).map((bullet) => <li key={bullet}>{bullet}</li>)}
            </ul>
          </section>
          <section className={`${styles.sourceLinks} ${styles.feeSourcesSection}`}>
            <span className={styles.feeSectionLabel}>OFFICIAL SOURCES</span>
            {drafts.feeExplainer.sourceLinks.slice(0, 2).map((source) => (
              <a href={source.url} key={source.url} target="_blank" rel="noreferrer">
                {source.label}<span aria-hidden="true">↗</span>
              </a>
            ))}
          </section>
          <footer className={styles.feeLastChecked}>
            <span>LAST CHECKED</span>
            <strong>{drafts.feeExplainer.lastChecked}</strong>
          </footer>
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
            if (event.target === event.currentTarget) closeEmailDialog();
          }}
        >
          <section
            aria-labelledby="email-dialog-title"
            aria-modal="true"
            className={styles.emailDialog}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeEmailDialog();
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
                onClick={closeEmailDialog}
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
                  disabled={gmailSendOutcome?.status === "success"}
                  onChange={(event) => {
                    setEmailRecipient(event.target.value);
                    invalidateSendConfirmation();
                  }}
                  placeholder="name@example.com"
                  required
                  type="email"
                  value={emailRecipient}
                />
              </label>
              <label className={styles.emailField}>
                <span>Subject</span>
                <input
                  disabled={gmailSendOutcome?.status === "success"}
                  onChange={(event) => {
                    setEmailSubject(event.target.value);
                    invalidateSendConfirmation();
                  }}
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
                  disabled={gmailSendOutcome?.status === "success"}
                  onClick={() => {
                    setIsEditingEmail((editing) => !editing);
                    invalidateSendConfirmation();
                  }}
                  type="button"
                >
                  {isEditingEmail ? "Preview email" : "Edit email"}
                </button>
              </div>

              {isEditingEmail ? (
                <label className={`${styles.emailField} ${styles.emailBodyEditor}`}>
                  <span>Message</span>
                  <textarea
                    disabled={gmailSendOutcome?.status === "success"}
                    onChange={(event) => {
                      setEmailBody(event.target.value);
                      invalidateSendConfirmation();
                    }}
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
                Open Gmail to prefill the recipient and subject, then paste the
                copied message into the draft. Review and send it there. Nothing
                sends automatically. “Open in email app” uses plain-text mailto.
              </p>
              {emailNotice && <p className={styles.emailNotice} role="status">{emailNotice}</p>}

              <section className={styles.workflowPanel} aria-label="Send with Gmail">
                <div>
                  <strong>Send using connected Gmail</strong>
                  <p className={styles.workflowDescription}>
                    Gmail sends only after you sign in and confirm the exact recipient, subject, and message below.
                    Retries of the exact same email won’t send duplicates; Gmail account and API quotas also apply.
                  </p>
                </div>
                {isCheckingGmailSession ? (
                  <p className={styles.workflowDescription} role="status">Checking send access…</p>
                ) : isGmailAuthenticated ? (
                  <p className={styles.workflowNotice} role="status">
                    GrowwLens send session is active. The email will be sent by the Gmail account configured for this app.
                  </p>
                ) : (
                  <div className={styles.workflowLogin}>
                    <label className={styles.emailField}>
                      <span>GrowwLens send access code</span>
                      <input
                        autoComplete="current-password"
                        disabled={isSigningIn}
                        onChange={(event) => setGmailAccessCode(event.target.value)}
                        onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void signInForGmail();
                          }
                        }}
                        type="password"
                        value={gmailAccessCode}
                      />
                    </label>
                    <button
                      className={styles.secondaryButton}
                      disabled={isSigningIn || !gmailAccessCode.trim()}
                      onClick={() => void signInForGmail()}
                      type="button"
                    >
                      {isSigningIn ? "Signing in…" : "Sign in"}
                    </button>
                  </div>
                )}
                {gmailAuthError && <p className={styles.workflowError} role="alert">{gmailAuthError}</p>}
                {gmailSendError && <p className={styles.workflowError} role="alert">{gmailSendError}</p>}
                {gmailSendOutcome && (
                  <p
                    className={gmailSendOutcome.status === "success" ? styles.workflowNotice : styles.workflowDescription}
                    role="status"
                  >
                    {gmailSendOutcome.message}{" "}
                    {gmailSendOutcome.url && (
                      <a href={gmailSendOutcome.url} rel="noreferrer" target="_blank">Open in Gmail Sent</a>
                    )}
                  </p>
                )}
                {isGmailAuthenticated && !isEditingEmail && !gmailSendOutcome && (
                  <button
                    className={styles.secondaryButton}
                    disabled={isCheckingGmailSession || isSendingGmail}
                    onClick={reviewGmailSend}
                    type="button"
                  >
                    Review before sending
                  </button>
                )}
                {isSendConfirmationOpen && !gmailSendOutcome && (
                  <section className={styles.approvalCard} aria-label="Confirm Gmail send">
                    <div className={styles.approvalDestination}>
                      <span>TO</span>
                      <strong>{emailRecipient}</strong>
                    </div>
                    <div className={styles.approvalDestination}>
                      <span>SUBJECT</span>
                      <strong>{emailSubject}</strong>
                    </div>
                    <div className={styles.approvalPreview}>
                      <h3>Exact message to send</h3>
                      <div className={styles.gmailSendBody}>{emailBody}</div>
                    </div>
                    <label className={styles.sendApprovalLabel}>
                      <input
                        checked={sendConfirmed}
                        disabled={isSendingGmail}
                        onChange={(event) => setSendConfirmed(event.target.checked)}
                        type="checkbox"
                      />
                      <span>I reviewed this exact email and approve sending it now.</span>
                    </label>
                    <footer className={`${styles.emailDialogActions} ${styles.sendConfirmActions}`}>
                      <button
                        className={styles.secondaryButton}
                        disabled={isSendingGmail}
                        onClick={() => {
                          setIsSendConfirmationOpen(false);
                          setSendConfirmed(false);
                        }}
                        type="button"
                      >
                        Back to preview
                      </button>
                      <button
                        className={styles.primaryButton}
                        disabled={!sendConfirmed || isSendingGmail}
                        onClick={() => void sendWithGmail()}
                        type="button"
                      >
                        {isSendingGmail ? "Sending email…" : "Send email now"}
                      </button>
                    </footer>
                  </section>
                )}
              </section>

              <footer className={styles.emailDialogActions}>
                <button
                  className={styles.secondaryButton}
                  onClick={closeEmailDialog}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className={styles.secondaryButton}
                  disabled={gmailSendOutcome?.status === "success"}
                  type="submit"
                >
                  Open in email app
                </button>
                <button
                  className={styles.primaryButton}
                  disabled={gmailSendOutcome?.status === "success"}
                  onClick={openGmailCompose}
                  type="button"
                >
                  Open Gmail &amp; copy message
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}

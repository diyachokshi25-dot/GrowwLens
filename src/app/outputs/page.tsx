"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import styles from "../page.module.css";
import { WorkspaceShell } from "../workspace-shell";
import { useWorkspace } from "../workspace-provider";
import {
  buildTemplateDraft,
  completePulseQuotes,
  countPulseWords,
  isProductDrafts,
} from "@/lib/product-outputs";
import { buildMailtoUrl, buildProductEmailDraft } from "@/lib/product-email";
import { getWeeklyRunId } from "@/lib/workflow-run-id";
import type {
  WorkflowAction,
  WorkflowActionResult,
  WorkflowPayload,
} from "@/lib/workflow-contract";
import { isWorkflowPayload } from "@/lib/workflow-contract";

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
    rawReviews,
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
  const [workflowAuthenticated, setWorkflowAuthenticated] = useState(false);
  const [workflowAuthLoading, setWorkflowAuthLoading] = useState(true);
  const [workflowCode, setWorkflowCode] = useState("");
  const [workflowAuthError, setWorkflowAuthError] = useState("");
  const [workflowAuthNotice, setWorkflowAuthNotice] = useState("");
  const [isApprovalDialogOpen, setIsApprovalDialogOpen] = useState(false);
  const [approvalPayload, setApprovalPayload] = useState<WorkflowPayload | null>(null);
  const [isExecutingActions, setIsExecutingActions] = useState(false);
  const [workflowActionError, setWorkflowActionError] = useState("");
  const [workflowActionResults, setWorkflowActionResults] = useState<
    Partial<Record<WorkflowAction, WorkflowActionResult>>
  >({});
  const notionResult = workflowActionResults.notion;
  const gmailResult = workflowActionResults.gmail;
  const hasRunningAction = [notionResult, gmailResult].some((result) => result?.status === "running");
  const hasFailedAction = [notionResult, gmailResult].some((result) => result?.status === "failed");
  const hasSuccessfulAction = [notionResult, gmailResult].some((result) => result?.status === "success");
  const hasActionResult = Boolean(notionResult || gmailResult);
  const allActionsSucceeded =
    notionResult?.status === "success" && gmailResult?.status === "success";
  const approvalStepStatus = allActionsSucceeded
    ? "Actions completed"
    : hasRunningAction || isExecutingActions
      ? "Running"
      : hasFailedAction
        ? "Action failed"
        : hasSuccessfulAction
          ? "Partial success"
          : hasActionResult
            ? "Awaiting result"
            : "Awaiting explicit approval";
  const approvalStepState = allActionsSucceeded
    ? "complete"
    : hasRunningAction || isExecutingActions
      ? "active"
      : hasFailedAction || hasSuccessfulAction
        ? "attention"
        : "pending";
  const pulseThemes = report.topThemes.filter((theme) => theme.count > 0).slice(0, 3);

  const refreshWorkflowStatus = useCallback(async () => {
    if (!approvalPayload || !workflowAuthenticated) return;
    setWorkflowActionError("");
    try {
      const response = await fetch(
        `/api/workflow/actions?runId=${encodeURIComponent(approvalPayload.runId)}`,
        { credentials: "same-origin" },
      );
      const result = await readJson(response);
      if (!response.ok) {
        if (response.status === 401) setWorkflowAuthenticated(false);
        throw new Error(getErrorMessage(result, "Could not check the latest action status."));
      }
      if (
        typeof result !== "object" ||
        result === null ||
        !("actions" in result) ||
        !Array.isArray(result.actions)
      ) {
        throw new Error("The status service returned an invalid response.");
      }
      const updates: Partial<Record<WorkflowAction, WorkflowActionResult>> = {};
      for (const item of result.actions) {
        if (isWorkflowActionResult(item)) updates[item.action] = item;
      }
      setWorkflowActionResults((current) => ({ ...current, ...updates }));
    } catch (error) {
      setWorkflowActionError(error instanceof Error ? error.message : "Could not check action status.");
    }
  }, [approvalPayload, workflowAuthenticated]);

  useEffect(() => {
    let active = true;
    fetch("/api/workflow/session", { credentials: "same-origin" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not check the internal actions session.");
        const result: unknown = await response.json();
        if (
          active &&
          typeof result === "object" &&
          result !== null &&
          "authenticated" in result &&
          typeof result.authenticated === "boolean"
        ) {
          setWorkflowAuthenticated(result.authenticated);
        }
      })
      .catch(() => {
        if (active) setWorkflowAuthError("Could not check the internal actions session.");
      })
      .finally(() => {
        if (active) setWorkflowAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let restoreTimer: number | undefined;
    try {
      const saved = sessionStorage.getItem("growwlens:workflow-approval");
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        !("savedAt" in parsed) ||
        typeof parsed.savedAt !== "number" ||
        Date.now() - parsed.savedAt > 8 * 60 * 60 * 1000 ||
        !("payload" in parsed) ||
        !isWorkflowPayload(parsed.payload)
      ) {
        sessionStorage.removeItem("growwlens:workflow-approval");
        return;
      }
      const payload = parsed.payload;
      const restored: Partial<Record<WorkflowAction, WorkflowActionResult>> = {};
      if ("results" in parsed && typeof parsed.results === "object" && parsed.results !== null) {
        for (const item of Object.values(parsed.results)) {
          if (isWorkflowActionResult(item)) restored[item.action] = item;
        }
      }
      restoreTimer = window.setTimeout(() => {
        setApprovalPayload(payload);
        setWorkflowActionResults(restored);
        setIsApprovalDialogOpen(true);
      }, 0);
    } catch {
      sessionStorage.removeItem("growwlens:workflow-approval");
    }
    return () => {
      if (restoreTimer !== undefined) window.clearTimeout(restoreTimer);
    };
  }, []);

  useEffect(() => {
    if (!approvalPayload) return;
    sessionStorage.setItem(
      "growwlens:workflow-approval",
      JSON.stringify({
        savedAt: Date.now(),
        payload: approvalPayload,
        results: workflowActionResults,
      }),
    );
  }, [approvalPayload, workflowActionResults]);

  useEffect(() => {
    if (approvalPayload && isApprovalDialogOpen && workflowAuthenticated) {
      const timer = window.setTimeout(() => {
        void refreshWorkflowStatus();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [approvalPayload, isApprovalDialogOpen, refreshWorkflowStatus, workflowAuthenticated]);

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
    setIsEmailDialogOpen(true);
  }

  function openEmailApp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    window.location.href = buildMailtoUrl(emailRecipient, emailSubject, emailBody);
    setEmailNotice("Your email app should open with this message ready to review and send.");
  }

  function createLocalDraft() {
    setDrafts(buildTemplateDraft(report, undefined, rawReviews ?? undefined));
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

      setDrafts(completePulseQuotes(payload.drafts, report, rawReviews ?? undefined));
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

  async function unlockWorkflowActions(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setWorkflowAuthError("");
    setWorkflowAuthNotice("");
    const code = workflowCode;
    setWorkflowCode("");
    try {
      const response = await fetch("/api/workflow/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ code }),
      });
      const result = await readJson(response);
      if (!response.ok) {
        throw new Error(getErrorMessage(result, "Could not unlock internal actions."));
      }
      setWorkflowAuthenticated(true);
      setWorkflowAuthNotice("Internal actions are unlocked for this browser session.");
    } catch (error) {
      setWorkflowAuthError(error instanceof Error ? error.message : "Could not unlock internal actions.");
    } finally {
      setWorkflowCode("");
    }
  }

  async function lockWorkflowActions() {
    setWorkflowAuthError("");
    try {
      const response = await fetch("/api/workflow/session", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Could not end the internal actions session.");
      setWorkflowAuthenticated(false);
      setWorkflowAuthNotice("Internal actions are locked.");
    } catch (error) {
      setWorkflowAuthError(error instanceof Error ? error.message : "Could not end the session.");
    }
  }

  function prepareApproval() {
    if (!workflowAuthenticated) {
      setEmailNotice("Unlock internal actions below before preparing an approved run.");
      return;
    }
    if (!emailRecipient.trim()) {
      setEmailNotice("Enter the Gmail draft recipient before reviewing the actions.");
      return;
    }

    const date = new Date().toISOString().slice(0, 10);
    const email = buildProductEmailDraft(drafts, report.feeIssue.title, date);
    const payload: WorkflowPayload = {
      runId: getWeeklyRunId(date),
      date,
      topThemes: drafts.weeklyPulse.topThemes.slice(0, 3),
      weeklyPulse: drafts.weeklyPulse,
      identifiedFeeIssue: report.feeIssue.title,
      feeExplanation: drafts.feeExplainer.bullets.slice(0, 6),
      sourceLinks: drafts.feeExplainer.sourceLinks.slice(0, 2),
      lastChecked: drafts.feeExplainer.lastChecked,
      gmail: {
        recipient: emailRecipient.trim(),
        subject: emailSubject || email.subject,
        body: emailBody || email.body,
      },
    };

    if (
      payload.topThemes.length !== 3 ||
      payload.weeklyPulse.supportingQuotes.length !== 3 ||
      payload.weeklyPulse.actionIdeas.length !== 3 ||
      payload.sourceLinks.length !== 2 ||
      payload.feeExplanation.length < 1
    ) {
      setEmailNotice("The report needs three themes, three quotes, three actions, and two sources before it can be shared.");
      return;
    }

    setApprovalPayload(payload);
    setWorkflowActionResults({});
    setWorkflowActionError("");
    setEmailNotice("");
    setIsEmailDialogOpen(false);
    setIsApprovalDialogOpen(true);
  }

  async function executeWorkflowActions(actions: WorkflowAction[]) {
    if (!approvalPayload || !workflowAuthenticated || isExecutingActions) return;
    setIsExecutingActions(true);
    setWorkflowActionError("");
    setWorkflowActionResults((current) => {
      const next = { ...current };
      for (const action of actions) {
        next[action] = { action, status: "running", message: "Working…" };
      }
      return next;
    });

    try {
      const response = await fetch("/api/workflow/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          approved: true,
          payload: approvalPayload,
          actions,
        }),
      });
      const result = await readJson(response);
      if (!response.ok) {
        if (response.status === 401) setWorkflowAuthenticated(false);
        throw new Error(getErrorMessage(result, "The approved actions could not be completed."));
      }
      if (
        typeof result !== "object" ||
        result === null ||
        !("results" in result) ||
        !Array.isArray(result.results)
      ) {
        throw new Error("The action service returned an invalid response.");
      }
      const updates: Partial<Record<WorkflowAction, WorkflowActionResult>> = {};
      for (const item of result.results) {
        if (isWorkflowActionResult(item)) updates[item.action] = item;
      }
      setWorkflowActionResults((current) => ({ ...current, ...updates }));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The approved actions could not be completed.";
      setWorkflowActionError(message);
      setWorkflowActionResults((current) => {
        const next = { ...current };
        for (const action of actions) {
          next[action] = { action, status: "failed", message };
        }
        return next;
      });
    } finally {
      setIsExecutingActions(false);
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

      <section className={`${styles.panel} ${styles.workflowMap}`} aria-labelledby="workflow-map-title">
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.sectionKicker}>WORKFLOW</span>
            <h2 id="workflow-map-title">From review data to approved sharing</h2>
          </div>
          <span className={styles.smallPill}>HUMAN APPROVAL REQUIRED</span>
        </div>
        <ol className={styles.workflowSteps}>
          <li className={styles.workflowStep} data-state="complete">
            <span className={styles.workflowStepNumber}>01</span>
            <strong>Upload</strong>
            <small>{rawReviews === null ? "Demo snapshot loaded" : "CSV loaded"}</small>
          </li>
          <li className={styles.workflowStep} data-state="complete">
            <span className={styles.workflowStepNumber}>02</span>
            <strong>Analyse</strong>
            <small>Current report ready</small>
          </li>
          <li className={styles.workflowStep} data-state={pulseThemes.length > 0 ? "complete" : "pending"}>
            <span className={styles.workflowStepNumber}>03</span>
            <strong>Identify themes</strong>
            <small>{report.themes.filter((theme) => theme.count > 0).length} themes identified</small>
          </li>
          <li className={styles.workflowStep} data-state={isGenerating ? "active" : "complete"}>
            <span className={styles.workflowStepNumber}>04</span>
            <strong>Generate pulse</strong>
            <small>{isGenerating ? "Drafting…" : `${draftGenerator === "groq" ? "AI" : "Template"} draft ready`}</small>
          </li>
          <li
            className={styles.workflowStep}
            data-state={isApprovalDialogOpen ? "active" : approvalPayload ? "complete" : "pending"}
          >
            <span className={styles.workflowStepNumber}>05</span>
            <strong>Review</strong>
            <small>
              {isApprovalDialogOpen
                ? "Review screen open"
                : approvalPayload
                  ? "Approval preview prepared"
                  : "Not started"}
            </small>
          </li>
          <li className={styles.workflowStep} data-state={approvalStepState}>
            <span className={styles.workflowStepNumber}>06</span>
            <strong>Approve</strong>
            <small>{approvalStepStatus}</small>
          </li>
        </ol>
        <div className={styles.workflowToolStatuses} aria-label="External action statuses" aria-live="polite">
          <div>
            <span>Notion append</span>
            <strong data-state={notionResult?.status ?? "pending"}>
              {notionResult ? capitalize(notionResult.status) : "Not run"}
            </strong>
            <small>{notionResult?.message ?? "Requires an approved action."}</small>
          </div>
          <div>
            <span>Gmail draft</span>
            <strong data-state={gmailResult?.status ?? "pending"}>
              {gmailResult ? capitalize(gmailResult.status) : "Not run"}
            </strong>
            <small>{gmailResult?.message ?? "Requires an approved action."}</small>
          </div>
          <p>Session unlock does not verify destination access. A tool is confirmed only when an approved action returns success.</p>
        </div>
      </section>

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

      <section className={`${styles.panel} ${styles.workflowPanel}`}>
        <div className={styles.panelHeader}>
          <div>
            <span className={styles.sectionKicker}>APPROVAL-GATED MCP ACTIONS</span>
            <h2>Share only after you approve</h2>
          </div>
          <span className={workflowAuthenticated ? styles.aiPill : styles.smallPill}>
            {workflowAuthLoading
              ? "CHECKING SESSION"
              : workflowAuthenticated
                ? "SESSION UNLOCKED"
                : "LOCKED"}
          </span>
        </div>
        <p className={styles.workflowDescription}>
          Review the exact content and destinations before requesting either
          action. Notion and Gmail access are not considered verified until an
          approved action returns success.
        </p>
        {workflowAuthenticated ? (
          <div className={styles.workflowSessionRow}>
            <span>Your internal-actions session is active for up to 8 hours.</span>
            <button
              className={styles.emailTextButton}
              onClick={lockWorkflowActions}
              type="button"
            >
              Lock actions
            </button>
          </div>
        ) : (
          <form className={styles.workflowLogin} onSubmit={unlockWorkflowActions}>
            <label className={styles.emailField}>
              <span>Internal actions access code</span>
              <input
                autoComplete="off"
                maxLength={200}
                name="internal-access-code"
                onChange={(event) => setWorkflowCode(event.target.value)}
                spellCheck={false}
                type="password"
                value={workflowCode}
              />
            </label>
            <button
              className={styles.primaryButton}
              disabled={workflowAuthLoading || workflowCode.length === 0}
              type="submit"
            >
              Unlock actions
            </button>
          </form>
        )}
        {workflowAuthNotice && (
          <p className={styles.workflowNotice} role="status">{workflowAuthNotice}</p>
        )}
        {workflowAuthError && (
          <p className={styles.workflowError} role="alert">{workflowAuthError}</p>
        )}
        <p className={styles.workflowPrivacy}>
          The code is checked on the server and exchanged for an HttpOnly session
          cookie; it is not kept in browser storage or sent with action requests.
        </p>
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
                <button
                  className={styles.secondaryButton}
                  disabled={!workflowAuthenticated}
                  onClick={prepareApproval}
                  type="button"
                >
                  Review Notion + Gmail
                </button>
                <button className={styles.primaryButton} type="submit">
                  Open in email app
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {isApprovalDialogOpen && approvalPayload && (
        <div
          className={styles.emailOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isExecutingActions) {
              setIsApprovalDialogOpen(false);
            }
          }}
        >
          <section
            aria-labelledby="workflow-approval-title"
            aria-modal="true"
            className={`${styles.emailDialog} ${styles.approvalDialog}`}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !isExecutingActions) {
                setIsApprovalDialogOpen(false);
              }
            }}
            role="dialog"
            tabIndex={-1}
          >
            <header className={styles.emailDialogHeader}>
              <div>
                <span className={styles.sectionKicker}>HUMAN REVIEW REQUIRED</span>
                <h2 id="workflow-approval-title">Review before sharing</h2>
              </div>
              <button
                aria-label="Close approval review"
                className={styles.emailCloseButton}
                disabled={isExecutingActions}
                onClick={() => setIsApprovalDialogOpen(false)}
                type="button"
              >
                ×
              </button>
            </header>

            <p className={styles.approvalSafetyNote}>
              Nothing has been shared yet. Approving sends this exact snapshot
              to the destinations below. Gmail creates a saved draft only; it
              never sends the email.
            </p>

            <div className={styles.approvalCard}>
              <div className={styles.approvalDestination}>
                <span>NOTION APPEND</span>
                <strong>GrowwLens — Weekly Product Pulse Log</strong>
                <small>A new dated entry will be appended; existing entries are not overwritten.</small>
              </div>
              <div className={styles.approvalPreview}>
                <h3>Weekly Product Pulse — {approvalPayload.date}</h3>
                <p><strong>Date:</strong> {approvalPayload.date}</p>
                <h4>Top 3 themes</h4>
                <ul>
                  {approvalPayload.topThemes.map((theme) => <li key={theme}>{theme}</li>)}
                </ul>
                <h4>Weekly Product Pulse</h4>
                <p>{approvalPayload.weeklyPulse.summary}</p>
                <p><strong>Key observation:</strong> {approvalPayload.weeklyPulse.keyObservation}</p>
                <h4>Product action ideas</h4>
                <ol>
                  {approvalPayload.weeklyPulse.actionIdeas.map((idea) => <li key={idea}>{idea}</li>)}
                </ol>
                <h4>Supporting customer quotes</h4>
                {approvalPayload.weeklyPulse.supportingQuotes.map((quote, index) => (
                  <blockquote key={`${quote.theme}-${quote.date}-${index}`}>
                    “{quote.text}”
                    <cite>{quote.theme} · {quote.date}</cite>
                  </blockquote>
                ))}
                <h4>Identified fee issue</h4>
                <p>{approvalPayload.identifiedFeeIssue}</p>
                <h4>Fee explanation</h4>
                <ul>
                  {approvalPayload.feeExplanation.map((bullet) => <li key={bullet}>{bullet}</li>)}
                </ul>
                <h4>Official sources</h4>
                <ul>
                  {approvalPayload.sourceLinks.map((source) => (
                    <li key={source.url}>
                      <a href={source.url} rel="noreferrer" target="_blank">
                        {source.label}
                      </a>
                    </li>
                  ))}
                </ul>
                <p><strong>Last checked:</strong> {approvalPayload.lastChecked}</p>
                <p className={styles.approvalRunId}>Run reference: {approvalPayload.runId}</p>
              </div>
              <ActionStatus
                result={workflowActionResults.notion}
                onRetry={() => executeWorkflowActions(["notion"])}
              />
            </div>

            <div className={styles.approvalCard}>
              <div className={styles.approvalDestination}>
                <span>GMAIL DRAFT</span>
                <strong>To: {approvalPayload.gmail.recipient}</strong>
                <small>Saved to Gmail Drafts. It will not be sent.</small>
              </div>
              <div className={styles.approvalPreview}>
                <div className={styles.emailSubjectLine}>{approvalPayload.gmail.subject}</div>
                {renderEmailBody(approvalPayload.gmail.body)}
              </div>
              <ActionStatus
                result={workflowActionResults.gmail}
                onRetry={() => executeWorkflowActions(["gmail"])}
              />
            </div>

            {workflowActionError && (
              <p className={styles.workflowError} role="alert">{workflowActionError}</p>
            )}
            {Object.values(workflowActionResults).some((result) => result?.status === "running") && (
              <button
                className={styles.emailTextButton}
                disabled={isExecutingActions}
                onClick={refreshWorkflowStatus}
                type="button"
              >
                Check latest action status
              </button>
            )}

            <footer className={styles.emailDialogActions}>
              {Object.keys(workflowActionResults).length === 0 ? (
                <button
                  className={styles.secondaryButton}
                  disabled={isExecutingActions}
                  onClick={() => {
                    setIsApprovalDialogOpen(false);
                    setApprovalPayload(null);
                    sessionStorage.removeItem("growwlens:workflow-approval");
                  }}
                  type="button"
                >
                  Reject
                </button>
              ) : (
                <button
                  className={styles.secondaryButton}
                  disabled={isExecutingActions}
                  onClick={() => setIsApprovalDialogOpen(false)}
                  type="button"
                >
                  Close
                </button>
              )}
              {Object.keys(workflowActionResults).length === 0 && (
                <button
                  className={styles.primaryButton}
                  disabled={isExecutingActions || !workflowAuthenticated}
                  onClick={() => executeWorkflowActions(["notion", "gmail"])}
                  type="button"
                >
                  {isExecutingActions ? "Executing approved actions…" : "Approve & Execute"}
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error("The action service returned an unreadable response.");
  }
}

function getErrorMessage(value: unknown, fallback: string): string {
  return typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
    ? value.error
    : fallback;
}

function isWorkflowActionResult(value: unknown): value is WorkflowActionResult {
  return (
    typeof value === "object" &&
    value !== null &&
    "action" in value &&
    (value.action === "notion" || value.action === "gmail") &&
    "status" in value &&
    (value.status === "running" ||
      value.status === "success" ||
      value.status === "failed" ||
      value.status === "pending") &&
    "message" in value &&
    typeof value.message === "string"
  );
}

function ActionStatus({
  result,
  onRetry,
}: {
  result?: WorkflowActionResult;
  onRetry: () => void;
}) {
  if (!result) {
    return <p className={styles.actionPending}>Waiting for your approval.</p>;
  }
  const statusClass =
    result.status === "success"
      ? styles.actionStatusSuccess
      : result.status === "failed"
        ? styles.actionStatusFailed
        : styles.actionStatusRunning;
  return (
    <div className={styles.actionStatus}>
      <p className={statusClass}>
        <strong>{result.status === "success" ? "Success" : capitalize(result.status)}</strong>
        {" · "}{result.message}
      </p>
      {result.url && result.status === "success" && (
        <a href={result.url} rel="noreferrer" target="_blank">Open destination</a>
      )}
      {result.status === "failed" && (
        <button className={styles.emailTextButton} onClick={onRetry} type="button">
          Retry this action
        </button>
      )}
    </div>
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

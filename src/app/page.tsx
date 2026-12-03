"use client";

import { useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import Link from "next/link";
import Papa from "papaparse";
import styles from "./page.module.css";
import { WorkspaceShell } from "./workspace-shell";
import { useWorkspace } from "./workspace-provider";
import { demoReport } from "@/lib/demo-report";
import { displayDate } from "@/lib/format-date";
import { analyzeReviews } from "@/lib/review-intelligence";
import { buildReviewExplorerRows, summarizeReviewRatings } from "@/lib/review-exploration";
import { buildTemplateDraft } from "@/lib/product-outputs";
import { clearReviewUpload, saveReviewUpload } from "@/lib/review-upload-storage";

const requiredColumns = ["review_date", "review_text"];

export default function Home() {
  const {
    report,
    rawReviews,
    setReport,
    setRawReviews,
    setSourceCsvFile,
    uploadPersistenceNotice,
    setUploadPersistenceNotice,
    sourceName,
    setSourceName,
    setDrafts,
    setDraftGenerator,
  } = useWorkspace();
  const [error, setError] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const ratingSummary = useMemo(
    () =>
      rawReviews === null
        ? null
        : summarizeReviewRatings(buildReviewExplorerRows(rawReviews, report.dateRange)),
    [rawReviews, report.dateRange],
  );
  const identifiedThemeCount = report.themes.filter((theme) => theme.count > 0).length;
  const topThemes = report.topThemes.filter((theme) => theme.count > 0).slice(0, 3);
  const largestThemeCount = Math.max(...topThemes.map((theme) => theme.count), 1);
  const analysisStatus = isAnalyzing
    ? "Analysis in progress"
    : error
      ? "Upload needs attention · current report retained"
      : rawReviews
        ? "CSV analysis ready"
        : "Precomputed demo snapshot";

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Choose a CSV file to analyze.");
      return;
    }

    setError("");
    setIsAnalyzing(true);
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: (result) => {
        const headers = (result.meta.fields ?? []).map((field) => field.trim().toLowerCase());
        const missing = requiredColumns.filter((column) => !headers.includes(column));
        if (missing.length > 0) {
          setError(`Missing required CSV column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`);
          setIsAnalyzing(false);
          return;
        }
        if (result.errors.length > 0) {
          setError(`Could not safely parse this CSV (${result.errors.length} parsing error${result.errors.length === 1 ? "" : "s"}). Check its quoting and try again.`);
          setIsAnalyzing(false);
          return;
        }

        try {
          const nextReport = analyzeReviews(result.data);
          setReport(nextReport);
          setRawReviews(result.data);
          setSourceCsvFile(file);
          setSourceName(file.name);
          setDrafts(buildTemplateDraft(nextReport, undefined, result.data));
          setDraftGenerator("template");
          setIsAnalyzing(false);
          void saveReviewUpload(file, result.data)
            .then(() => setUploadPersistenceNotice(""))
            .catch(() => {
              setUploadPersistenceNotice(
                "The CSV is available for this session, but browser storage could not save it. Keep the original file to restore it after reload.",
              );
            });
        } catch (analysisError) {
          setError(analysisError instanceof Error ? analysisError.message : "The CSV could not be analyzed.");
          setIsAnalyzing(false);
        }
      },
      error: (parseError) => {
        setError(`Could not read the CSV: ${parseError.message}`);
        setIsAnalyzing(false);
      },
    });
  }

  async function resetDemo() {
    try {
      await clearReviewUpload();
    } catch {
      setError("Could not clear the saved CSV from this browser. The demo was not reset.");
      return;
    }

    setReport(demoReport);
    setRawReviews(null);
    setSourceCsvFile(null);
    setSourceName("Groww reviews · 12-week sample");
    setError("");
    setUploadPersistenceNotice("");
    setDrafts(buildTemplateDraft(demoReport));
    setDraftGenerator("template");
  }

  return (
    <WorkspaceShell>
      <section className={`${styles.hero} ${styles.pageHero}`}>
        <div>
          <div className={styles.eyebrow}>
            <span className={styles.statusDot} />
            REVIEW INTELLIGENCE
          </div>
          <h1>Customer feedback, at a glance.</h1>
          <p className={styles.heroCopy}>
            See the strongest signals first. Open Reviews for customer comments,
            or Pulse &amp; fees for the team update.
          </p>
        </div>
        <label className={styles.uploadButton}>
          <input type="file" accept=".csv,text/csv" onChange={onFileChange} />
          {isAnalyzing ? "Analyzing reviews…" : "Upload CSV & analyze"}
          <span aria-hidden="true">↑</span>
        </label>
      </section>

      {error && (
        <div className={styles.errorBanner} role="alert">
          <span>Couldn’t analyze this file.</span> {error}
        </div>
      )}
      {uploadPersistenceNotice && (
        <div className={styles.errorBanner} role="alert">
          <span>Uploaded CSV storage notice.</span> {uploadPersistenceNotice}
        </div>
      )}

      <div className={styles.sourceStrip}>
        <div className={styles.sourceIcon}>CSV</div>
        <div>
          <strong>{sourceName}</strong>
          <span>{report.totalReviews.toLocaleString("en-IN")} reviews in the current report</span>
        </div>
        <button className={styles.textButton} onClick={resetDemo} type="button">
          Reset to demo
        </button>
      </div>

      <section className={styles.datasetMetaGrid} aria-label="Dataset status">
        <div className={styles.datasetMetaItem}>
          <span>DATA PERIOD</span>
          <strong>{displayDate(report.dateRange.from)} – {displayDate(report.dateRange.to)}</strong>
          <small>Latest 12-week review window</small>
        </div>
        <div className={styles.datasetMetaItem}>
          <span>DATA UPDATED THROUGH</span>
          <strong>{displayDate(report.dateRange.to)}</strong>
          <small>Most recent review in this analysis</small>
        </div>
        <div className={styles.datasetMetaItem}>
          <span>REVIEW ANALYSIS</span>
          <strong className={isAnalyzing ? styles.statusTextActive : ""} role="status">
            {analysisStatus}
          </strong>
          <small>
            {rawReviews === null
              ? "Aggregate snapshot; full review rows are not bundled"
              : `${rawReviews.length.toLocaleString("en-IN")} original CSV rows loaded in this browser`}
          </small>
        </div>
      </section>

      <div className={styles.privacyNote}>
        CSV analysis and its original file stay in this browser. Review excerpts
        are sent to Groq only after you approve AI drafting on the Pulse &amp; fees page.
      </div>

      <section className={styles.statsGrid} aria-label="Review overview">
        <article className={styles.statCard}>
          <span className={styles.statLabel}>TOTAL REVIEWS</span>
          <strong>{report.totalReviews.toLocaleString("en-IN")}</strong>
          <span className={styles.statFoot}>in the analyzed period</span>
        </article>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>POSITIVE REVIEWS</span>
          <strong>{ratingSummary === null || ratingSummary.rated === 0 ? "—" : ratingSummary.positive.toLocaleString("en-IN")}</strong>
          <span className={styles.statFoot}>
            {ratingSummary === null
              ? "Rating totals unavailable in demo snapshot"
              : ratingSummary.rated === 0
                ? "No valid ratings in this period"
                : `4–5 stars · ${ratingSummary.rated.toLocaleString("en-IN")} rated reviews`}
          </span>
        </article>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>NEGATIVE REVIEWS</span>
          <strong>{ratingSummary === null || ratingSummary.rated === 0 ? "—" : ratingSummary.negative.toLocaleString("en-IN")}</strong>
          <span className={styles.statFoot}>
            {ratingSummary === null
              ? "Rating totals unavailable in demo snapshot"
              : ratingSummary.rated === 0
                ? "No valid ratings in this period"
                : "1–2 stars · 3-star reviews are neutral"}
          </span>
        </article>
        <article className={`${styles.statCard} ${styles.statCardAccent}`}>
          <span className={styles.statLabel}>IDENTIFIED THEMES</span>
          <strong>{identifiedThemeCount}</strong>
          <span className={styles.statFoot}>themes with one or more matching reviews</span>
        </article>
      </section>

      <div className={styles.contentGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <span className={styles.sectionKicker}>TOP REVIEW THEMES</span>
              <h2>What customers are talking about</h2>
            </div>
            <Link className={styles.textButton} href="/reviews">Inspect reviews</Link>
          </div>
          <div className={styles.themePreviewGrid}>
            {topThemes.map((theme, index) => (
              <article className={styles.themePreviewCard} key={theme.name}>
                <div className={styles.themePreviewTop}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span>{theme.sharePct}% of reviews</span>
                </div>
                <h3>{theme.name}</h3>
                <div className={styles.themePreviewCount}>
                  <strong>{theme.count.toLocaleString("en-IN")}</strong>
                  <span>matching reviews</span>
                </div>
                <div className={styles.themePreviewBar}>
                  <div
                    className={styles.barFill}
                    role="img"
                    aria-label={`${theme.count} reviews in ${theme.name}`}
                    style={{ width: `${Math.max((theme.count / largestThemeCount) * 100, 2)}%` }}
                  />
                </div>
              </article>
            ))}
          </div>
          <div className={styles.panelFoot}>
            Showing the three highest-volume themes. {report.unclassifiedCount.toLocaleString("en-IN")} reviews did not match the fixed theme vocabulary and remain unclassified.
          </div>
        </section>

        <section className={`${styles.panel} ${styles.feePanel}`}>
          <div className={styles.panelHeader}>
            <div>
              <span className={styles.sectionKicker}>FEE CONFUSION SIGNAL</span>
              <h2>Worth a closer look</h2>
            </div>
            <span className={styles.alertIcon}>!</span>
          </div>
          <h3>{report.feeIssue.title}</h3>
          <p className={styles.feeSummary}>
            {report.feeIssue.clarityCandidateCount} reviews mention a fee and a
            clarity concern; {report.feeIssue.sellSideCandidateCount} also mention
            selling or an order.
          </p>
          {report.feeIssue.evidence && (
            <blockquote className={styles.feeQuote}>
              “{report.feeIssue.evidence.text}”
              <cite>{report.feeIssue.evidence.platform} · {displayDate(report.feeIssue.evidence.date)}</cite>
            </blockquote>
          )}
          <p className={styles.caveat}>{report.feeIssue.caveat}</p>
          <Link className={styles.feePanelLink} href="/outputs">View fee explanation</Link>
        </section>
      </div>

      <details className={styles.methodDetails}>
        <summary>How are themes identified?</summary>
        <p>
          Reviews are assigned to the first matching theme from a fixed,
          inspectable keyword list. This is a triage layer, not semantic AI
          clustering. Fee facts and links come from Groww&apos;s published pricing
          and calculator pages.
        </p>
      </details>
    </WorkspaceShell>
  );
}

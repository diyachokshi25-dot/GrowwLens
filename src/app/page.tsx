"use client";

import { useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import Papa from "papaparse";
import styles from "./page.module.css";
import { WorkspaceShell } from "./workspace-shell";
import { useWorkspace } from "./workspace-provider";
import { demoReport } from "@/lib/demo-report";
import { displayDate } from "@/lib/format-date";
import { analyzeReviews } from "@/lib/review-intelligence";
import { buildTemplateDraft } from "@/lib/product-outputs";
import { clearReviewUpload, saveReviewUpload } from "@/lib/review-upload-storage";

const requiredColumns = ["review_date", "review_text"];

export default function Home() {
  const {
    report,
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

  const largestThemeCount = useMemo(
    () => Math.max(...report.themes.map((theme) => theme.count), 1),
    [report.themes],
  );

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
          setDrafts(buildTemplateDraft(nextReport));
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
          {isAnalyzing ? "Analyzing reviews…" : "Upload review CSV"}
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
          <span>
            Latest 12 weeks · {displayDate(report.dateRange.from)} –{" "}
            {displayDate(report.dateRange.to)}
          </span>
        </div>
        <button className={styles.textButton} onClick={resetDemo} type="button">
          Reset to demo
        </button>
      </div>

      <div className={styles.privacyNote}>
        CSV analysis and its original file stay in this browser. Review excerpts
        are sent to Groq only after you approve AI drafting on the Pulse &amp; fees page.
      </div>

      <section className={styles.statsGrid} aria-label="Review overview">
        <article className={styles.statCard}>
          <span className={styles.statLabel}>REVIEWS ANALYZED</span>
          <strong>{report.totalReviews.toLocaleString("en-IN")}</strong>
          <span className={styles.statFoot}>in the latest 12 weeks</span>
        </article>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>THEMES TRACKED</span>
          <strong>{report.themes.length}</strong>
          <span className={styles.statFoot}>transparent keyword clusters</span>
        </article>
        <article className={styles.statCard}>
          <span className={styles.statLabel}>FEE MENTIONS</span>
          <strong>{report.feeIssue.feeMentionCount}</strong>
          <span className={styles.statFoot}>reviews mention a fee or charge</span>
        </article>
        <article className={`${styles.statCard} ${styles.statCardAccent}`}>
          <span className={styles.statLabel}>SELL-SIDE CLARITY SIGNAL</span>
          <strong>{report.feeIssue.sellSideCandidateCount}</strong>
          <span className={styles.statFoot}>candidates to review</span>
        </article>
      </section>

      <div className={styles.contentGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHeader}>
            <div>
              <span className={styles.sectionKicker}>THEME LANDSCAPE</span>
              <h2>What customers are talking about</h2>
            </div>
            <span className={styles.smallPill}>TOP 5</span>
          </div>
          <div className={styles.themeList}>
            {report.themes.map((theme, index) => (
              <div className={styles.themeRow} key={theme.name}>
                <span className={styles.themeRank}>{String(index + 1).padStart(2, "0")}</span>
                <div className={styles.themeMain}>
                  <div className={styles.themeInfo}>
                    <strong>{theme.name}</strong>
                    <span>{theme.count.toLocaleString("en-IN")} reviews</span>
                  </div>
                  <div
                    className={styles.barTrack}
                    role="img"
                    aria-label={`${theme.count} reviews in ${theme.name}`}
                  >
                    <span
                      className={styles.barFill}
                      style={{ width: `${Math.max((theme.count / largestThemeCount) * 100, 2)}%` }}
                    />
                  </div>
                </div>
                <span className={styles.themeShare}>{theme.sharePct}%</span>
              </div>
            ))}
          </div>
          <div className={styles.panelFoot}>
            {report.unclassifiedCount.toLocaleString("en-IN")} reviews did not match
            these specific themes, so they are not forced into a cluster.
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
          <p className={styles.caveat}>{report.feeIssue.caveat}</p>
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

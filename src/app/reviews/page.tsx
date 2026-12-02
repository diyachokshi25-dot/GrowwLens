"use client";

import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Papa from "papaparse";
import styles from "../page.module.css";
import { WorkspaceShell } from "../workspace-shell";
import { useWorkspace } from "../workspace-provider";
import { displayDate } from "@/lib/format-date";
import { buildReviewExportRows } from "@/lib/review-export";
import type { ReviewQuote } from "@/lib/review-intelligence";

export default function ReviewsPage() {
  const {
    report,
    rawReviews,
    sourceCsvFile,
    sourceName,
    uploadPersistenceNotice,
  } = useWorkspace();
  const comments = [report.feeIssue.evidence, ...report.quotes]
    .filter((quote): quote is ReviewQuote => quote !== null)
    .filter(
      (quote, index, quotes) =>
        quotes.findIndex(
        (candidate) =>
          candidate.date === quote.date &&
          candidate.text === quote.text,
        ) === index,
    );
  const sourceFileInputRef = useRef<HTMLInputElement>(null);
  const [downloadError, setDownloadError] = useState("");

  function downloadReviews() {
    if (sourceCsvFile) {
      const url = URL.createObjectURL(sourceCsvFile);
      downloadFile(url, sourceCsvFile.name);
      return;
    }

    if (rawReviews === null) {
      sourceFileInputRef.current?.click();
      return;
    }

    const records = buildReviewExportRows(rawReviews);
    const csv = Papa.unparse(records);
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const baseName =
      sourceName
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-z0-9-_]+/gi, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase() || "reviews";
    downloadFile(url, `${baseName}-reviews.csv`);
  }

  function downloadSelectedSource(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setDownloadError("Choose the original CSV file to download.");
      return;
    }

    setDownloadError("");
    downloadFile(URL.createObjectURL(file), file.name);
  }

  function downloadFile(url: string, filename: string) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  const hasFullSource = sourceCsvFile !== null || rawReviews !== null;

  return (
    <WorkspaceShell>
      <section className={`${styles.hero} ${styles.pageHero}`}>
        <div>
          <div className={styles.eyebrow}>
            <span className={styles.statusDot} />
            VOICE OF CUSTOMER
          </div>
          <h1>Read the customer comments.</h1>
          <p className={styles.heroCopy}>
            Open an excerpt to see its full selected text, theme, and
            source. The rest of the report stays out of the way until you need it.
          </p>
        </div>
        <button
          className={`${styles.secondaryButton} ${styles.downloadButton}`}
          onClick={downloadReviews}
          aria-label={
            sourceCsvFile
              ? `Download the original ${sourceCsvFile.name} file`
              : rawReviews
                ? `Download all ${rawReviews.length.toLocaleString()} uploaded reviews as CSV`
                : "Choose the original CSV file to download"
          }
          title={
            sourceCsvFile
              ? "Download the original uploaded CSV without changing its contents"
              : rawReviews
                ? `Export all ${rawReviews.length.toLocaleString()} uploaded rows`
                : "Select your original CSV to download it unchanged"
          }
          type="button"
        >
          <span aria-hidden="true">↓</span>
          Download reviews
        </button>
        <input
          accept=".csv,text/csv"
          aria-label="Select original CSV to download"
          className={styles.hiddenDownloadInput}
          onChange={downloadSelectedSource}
          ref={sourceFileInputRef}
          tabIndex={-1}
          type="file"
        />
      </section>
      {downloadError && (
        <div className={styles.errorBanner} role="alert">
          <span>Download unavailable.</span> {downloadError}
        </div>
      )}

      <div className={styles.sourceStrip}>
        <div className={styles.sourceIcon}>CSV</div>
        <div>
          <strong>{sourceName}</strong>
          <span>
            {comments.length} selected excerpts · {displayDate(report.dateRange.from)} –{" "}
            {displayDate(report.dateRange.to)}
          </span>
        </div>
        {!hasFullSource && (
          <p className={styles.downloadHint} role="note">
            {uploadPersistenceNotice
              ? `${uploadPersistenceNotice} Click Download reviews to select the original CSV again.`
              : "The demo includes selected excerpts, not the complete source CSV. Click Download reviews to select your original file, or upload it on Overview for analysis."}
          </p>
        )}
      </div>

      <div className={styles.commentsIntro}>
        <div>
          <span className={styles.sectionKicker}>SELECTED REVIEW EXCERPTS</span>
          <h2>Start with the signal. Expand to read more.</h2>
        </div>
        <p>
          These are human-readable examples, not a complete list of every review
          in the uploaded file.
        </p>
      </div>

      <section className={styles.reviewList} aria-label="Expandable customer review comments">
        {comments.map((comment, index) => (
          <details className={styles.reviewCard} key={`${comment.theme}-${comment.date}-${index}`}>
            <summary className={styles.reviewSummary}>
              <div className={styles.reviewMeta}>
                <span className={styles.reviewTheme}>{comment.theme}</span>
                <span>{comment.rating ? `${comment.rating}★` : "Unrated"}</span>
                <span>{comment.platform}</span>
                <span>{displayDate(comment.date)}</span>
              </div>
              <p>
                {comment.text.length > 150
                  ? `${comment.text.slice(0, 147).trimEnd()}...`
                  : comment.text}
              </p>
              <span className={styles.expandLabel}>
                <span className={styles.closedLabel}>Read excerpt</span>
                <span className={styles.openLabel}>Close excerpt</span>
                <span className={styles.expandIcon} aria-hidden="true">⌄</span>
              </span>
            </summary>
            <div className={styles.reviewExpanded}>
              <blockquote>“{comment.text}”</blockquote>
              <p>
                This excerpt was selected as a lower-rated or fee-clarity example
                from its theme. Treat it as qualitative evidence, not proof of a
                general customer trend.
              </p>
            </div>
          </details>
        ))}
        {comments.length === 0 && (
          <div className={styles.emptyState}>
            No qualifying comments were found in this report.
          </div>
        )}
      </section>

    </WorkspaceShell>
  );
}

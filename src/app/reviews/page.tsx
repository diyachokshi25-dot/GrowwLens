"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Papa from "papaparse";
import styles from "../page.module.css";
import { WorkspaceShell } from "../workspace-shell";
import { useWorkspace } from "../workspace-provider";
import { displayDate } from "@/lib/format-date";
import { buildReviewExportRows } from "@/lib/review-export";
import type { ReviewRow } from "@/lib/review-intelligence";
import { buildReviewExplorerRows } from "@/lib/review-exploration";
import {
  MAX_DISPLAYED_REVIEW_ROWS,
  selectRelevantReviewRows,
} from "@/lib/review-exploration";
import type { ReviewExplorerRow } from "@/lib/review-exploration";

export default function ReviewsPage() {
  return (
    <Suspense
      fallback={
        <WorkspaceShell>
          <div className={styles.emptyState} role="status">Loading reviews…</div>
        </WorkspaceShell>
      }
    >
      <ReviewsPageContent />
    </Suspense>
  );
}

function ReviewsPageContent() {
  const searchParams = useSearchParams();
  const {
    report,
    rawReviews,
    sourceCsvFile,
    sourceName,
    uploadPersistenceNotice,
  } = useWorkspace();
  const [search, setSearch] = useState("");
  const [ratingFilter, setRatingFilter] = useState("");
  const [themeFilter, setThemeFilter] = useState(searchParams.get("theme") ?? "");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [demoRows, setDemoRows] = useState<ReviewExplorerRow[] | null>(null);
  const [demoLoadError, setDemoLoadError] = useState("");

  useEffect(() => {
    if (rawReviews !== null) return;

    let isActive = true;
    fetch("/reviews_sample.csv")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Could not load demo reviews (HTTP ${response.status}).`);
        }
        return response.text();
      })
      .then((csv) => {
        const result = Papa.parse<ReviewRow>(csv, {
          header: true,
          skipEmptyLines: "greedy",
        });
        if (result.errors.length > 0) {
          throw new Error("The bundled demo review CSV could not be parsed.");
        }

        const headers = (result.meta.fields ?? []).map((field) => field.trim().toLowerCase());
        const missing = ["review_date", "review_text"].filter((field) => !headers.includes(field));
        if (missing.length > 0) {
          throw new Error(`The bundled demo review CSV is missing required columns: ${missing.join(", ")}.`);
        }

        const rows = selectRelevantReviewRows(
          buildReviewExplorerRows(result.data, report.dateRange),
        );
        if (rows.length === 0) {
          throw new Error("The bundled demo review CSV contains no theme-matched reviews.");
        }
        if (isActive) {
          setDemoRows(rows);
          setDemoLoadError("");
        }
      })
      .catch((error: unknown) => {
        if (isActive) {
          setDemoLoadError(
            error instanceof Error ? error.message : "Could not load the bundled demo reviews.",
          );
        }
      });

    return () => {
      isActive = false;
    };
  }, [rawReviews, report.dateRange]);

  const reviews = useMemo<ReviewExplorerRow[]>(
    () => {
      const entries = rawReviews === null
        ? demoRows ?? []
        : selectRelevantReviewRows(
            buildReviewExplorerRows(rawReviews, report.dateRange),
          );
      return entries.sort((a, b) => b.date.localeCompare(a.date));
    },
    [demoRows, rawReviews, report.dateRange],
  );
  const themeOptions = useMemo(
    () => Array.from(new Set(reviews.map((review) => review.theme))).sort(),
    [reviews],
  );
  const filteredReviews = useMemo(() => {
    const query = search.trim().toLowerCase();
    return reviews.filter((review) => {
      if (query && !`${review.title} ${review.text} ${review.platform} ${review.theme}`.toLowerCase().includes(query)) {
        return false;
      }
      if (ratingFilter === "unrated" && review.rating !== null) return false;
      if (ratingFilter && ratingFilter !== "unrated" && review.rating !== Number(ratingFilter)) return false;
      if (themeFilter && review.theme !== themeFilter) return false;
      if (dateFrom && review.date < dateFrom) return false;
      if (dateTo && review.date > dateTo) return false;
      return true;
    });
  }, [dateFrom, dateTo, ratingFilter, reviews, search, themeFilter]);
  const hasActiveFilters = Boolean(search || ratingFilter || themeFilter || dateFrom || dateTo);

  function downloadReviews() {
    if (sourceCsvFile) {
      const url = URL.createObjectURL(sourceCsvFile);
      downloadFile(url, sourceCsvFile.name);
      return;
    }

    if (rawReviews === null) {
      downloadFile("/reviews_sample.csv", "reviews_sample.csv");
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

  function downloadFile(url: string, filename: string) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (url.startsWith("blob:")) {
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    }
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
                : "Download the bundled demo reviews CSV"
          }
          title={
            sourceCsvFile
              ? "Download the original uploaded CSV without changing its contents"
              : rawReviews
                ? `Export all ${rawReviews.length.toLocaleString()} uploaded rows`
                : "Download the bundled reviews_sample.csv file"
          }
          type="button"
        >
          <span aria-hidden="true">↓</span>
          Download reviews
        </button>
      </section>

      <div className={styles.sourceStrip}>
        <div className={styles.sourceIcon}>CSV</div>
        <div>
          <strong>{sourceName}</strong>
          <span>
            {rawReviews === null && demoRows === null
              ? "Loading relevant reviews…"
              : `${reviews.length.toLocaleString("en-IN")} relevant reviews shown from ${report.totalReviews.toLocaleString("en-IN")} analysed`} · {displayDate(report.dateRange.from)} –{" "}
            {displayDate(report.dateRange.to)}
          </span>
        </div>
        {!hasFullSource && (
          <p className={styles.downloadHint} role="note">
            The demo displays up to {MAX_DISPLAYED_REVIEW_ROWS} theme-matched reviews from the 5,500-review analysis. Upload a CSV on Overview to explore its full source.
            {uploadPersistenceNotice ? ` ${uploadPersistenceNotice}` : ""}
          </p>
        )}
      </div>

      <div className={styles.commentsIntro}>
        <div>
          <span className={styles.sectionKicker}>REVIEW EVIDENCE</span>
          <h2>Find the reviews behind each theme.</h2>
        </div>
        <p>
          Up to {MAX_DISPLAYED_REVIEW_ROWS} theme-matched reviews are selected proportionally across themes, with newer reviews prioritized. Search and filters apply to this selection.
        </p>
      </div>

      <section className={styles.reviewFilterPanel} aria-label="Review search and filters">
        <label className={`${styles.filterField} ${styles.searchFilter}`}>
          <span>Search reviews</span>
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search review text, platform, or theme"
            type="search"
            value={search}
          />
        </label>
        <label className={styles.filterField}>
          <span>Rating</span>
          <select onChange={(event) => setRatingFilter(event.target.value)} value={ratingFilter}>
            <option value="">All ratings</option>
            <option value="5">5 stars</option>
            <option value="4">4 stars</option>
            <option value="3">3 stars</option>
            <option value="2">2 stars</option>
            <option value="1">1 star</option>
            <option value="unrated">Unrated</option>
          </select>
        </label>
        <label className={styles.filterField}>
          <span>Theme</span>
          <select onChange={(event) => setThemeFilter(event.target.value)} value={themeFilter}>
            <option value="">All themes</option>
            {themeOptions.map((theme) => <option key={theme} value={theme}>{theme}</option>)}
          </select>
        </label>
        <label className={styles.filterField}>
          <span>From date</span>
          <input
            max={report.dateRange.to}
            min={report.dateRange.from}
            onChange={(event) => setDateFrom(event.target.value)}
            type="date"
            value={dateFrom}
          />
        </label>
        <label className={styles.filterField}>
          <span>To date</span>
          <input
            max={report.dateRange.to}
            min={report.dateRange.from}
            onChange={(event) => setDateTo(event.target.value)}
            type="date"
            value={dateTo}
          />
        </label>
      </section>

      <div className={styles.reviewResultsHeader} aria-live="polite">
        <span><strong>{filteredReviews.length.toLocaleString("en-IN")}</strong> of {reviews.length.toLocaleString("en-IN")} reviews</span>
        {hasActiveFilters && (
          <button
            className={styles.textButton}
            onClick={() => {
              setSearch("");
              setRatingFilter("");
              setThemeFilter("");
              setDateFrom("");
              setDateTo("");
            }}
            type="button"
          >
            Clear filters
          </button>
        )}
      </div>

      <section className={styles.reviewList} aria-label="Customer reviews">
        {rawReviews === null && demoRows === null && !demoLoadError && (
          <div className={styles.emptyState} role="status">Loading relevant reviews…</div>
        )}
        {demoLoadError && (
          <div className={styles.emptyState} role="alert">{demoLoadError}</div>
        )}
        {filteredReviews.map((review) => (
          <article className={styles.reviewCard} key={review.id}>
            <div className={styles.reviewEntryHeader}>
              <div className={styles.reviewMeta}>
                <span className={styles.reviewTheme}>{review.theme}</span>
                <span>{review.rating === null ? "Unrated" : `${review.rating}★`}</span>
              </div>
              <span className={styles.reviewDate}>{displayDate(review.date)}</span>
            </div>
            {review.title && <h3 className={styles.reviewTitle}>{review.title}</h3>}
            <p className={styles.reviewEntryText}>{review.text || "No review text was provided."}</p>
            <div className={styles.reviewEntryFooter}>{review.platform}</div>
          </article>
        ))}
        {filteredReviews.length === 0 && !demoLoadError && !(rawReviews === null && demoRows === null) && (
          <div className={styles.emptyState}>
            {reviews.length === 0
              ? "No theme-matched reviews were found in this report."
              : "No reviews match these search terms and filters."}
          </div>
        )}
      </section>

    </WorkspaceShell>
  );
}

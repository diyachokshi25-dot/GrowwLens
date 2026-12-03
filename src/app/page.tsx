"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import Papa from "papaparse";
import styles from "./page.module.css";
import { WorkspaceShell } from "./workspace-shell";
import { useWorkspace } from "./workspace-provider";
import { demoReport } from "@/lib/demo-report";
import { displayDate } from "@/lib/format-date";
import { analyzeReviews } from "@/lib/review-intelligence";
import { buildReviewExplorerRows } from "@/lib/review-exploration";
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
    drafts,
    setDrafts,
    setDraftGenerator,
  } = useWorkspace();
  const [error, setError] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isPulseOpen, setIsPulseOpen] = useState(false);
  const investigationRef = useRef<HTMLElement>(null);
  const waveSvgRef = useRef<SVGSVGElement>(null);
  const redrawWaveRef = useRef<(() => void) | null>(null);
  const wavePointerRef = useRef({ x: 0.5, y: 0.5, active: false });
  const waveGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const suppressWaveClickRef = useRef(false);

  useEffect(() => {
    if (!isPulseOpen) return;
    investigationRef.current?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  }, [isPulseOpen]);

  useEffect(() => {
    const svg = waveSvgRef.current;
    if (!svg) return;

    const paths = Array.from(svg.querySelectorAll("path"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frameId = 0;

    function drawWave(timestamp: number) {
      const time = reducedMotion ? 0 : timestamp / 1000;
      const pointer = wavePointerRef.current;

      paths.forEach((path, index) => {
        const points: string[] = [];
        const layerScale = 0.28 + (index / 8) * 0.72;
        for (let point = 0; point <= 72; point += 1) {
          const progress = point / 72;
          const x = 12 + progress * 396;
          const drift = reducedMotion ? 0 : Math.sin(time * 0.8) * 0.03;
          const shiftedProgress = progress + drift;
          const gaussian = (center: number, width: number) =>
            Math.exp(-Math.pow((shiftedProgress - center) / width, 2));
          const centerPeak = reducedMotion ? 1 : 1 + Math.sin(time * 0.9) * 0.08;
          const waveShape =
            0.34 * gaussian(0.2, 0.07) -
            0.52 * gaussian(0.31, 0.06) +
            centerPeak * gaussian(0.49, 0.13) -
            0.5 * gaussian(0.66, 0.065) +
            0.42 * gaussian(0.82, 0.08);
          const ambientFlow = reducedMotion
            ? 0
            : Math.sin(progress * Math.PI * 12 - time * 1.3) *
              Math.sin(progress * Math.PI) *
              0.045;
          const pointerDistance = (progress - pointer.x) / 0.075;
          const pointerWeight = Math.exp(-pointerDistance * pointerDistance);
          const touchBend = pointer.active
            ? pointerWeight *
              ((pointer.y - 0.5) * 0.72 +
                (reducedMotion ? 0.1 : Math.sin(time * 2.4 + index * 0.12) * 0.12))
            : 0;
          const y = 75 - (waveShape + ambientFlow + touchBend) * layerScale * 46;
          points.push(`${point === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`);
        }
        path.setAttribute("d", points.join(" "));
      });

      if (!reducedMotion) frameId = window.requestAnimationFrame(drawWave);
    }

    redrawWaveRef.current = () => {
      if (reducedMotion) {
        window.cancelAnimationFrame(frameId);
        frameId = window.requestAnimationFrame(drawWave);
      }
    };
    frameId = window.requestAnimationFrame(drawWave);
    return () => {
      window.cancelAnimationFrame(frameId);
      redrawWaveRef.current = null;
    };
  }, []);

  function updateWavePointer(event: ReactPointerEvent<HTMLButtonElement>) {
    const svg = waveSvgRef.current;
    if (!svg) return;

    const bounds = svg.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    wavePointerRef.current = {
      x: Math.max(0, Math.min(1, x)),
      y: Math.max(0, Math.min(1, y)),
      active: x >= 0 && x <= 1 && y >= 0 && y <= 1,
    };
    redrawWaveRef.current?.();
  }

  function handleWavePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    suppressWaveClickRef.current = false;
    if (event.pointerType === "mouse") return;

    event.currentTarget.setPointerCapture(event.pointerId);
    waveGestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    updateWavePointer(event);
  }

  function handleWavePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    updateWavePointer(event);
    const gesture = waveGestureRef.current;
    if (gesture?.pointerId === event.pointerId) {
      gesture.moved ||= Math.hypot(
        event.clientX - gesture.startX,
        event.clientY - gesture.startY,
      ) > 8;
    }
  }

  function handleWavePointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const gesture = waveGestureRef.current;
    if (gesture?.pointerId !== event.pointerId) return;

    suppressWaveClickRef.current = gesture.moved;
    waveGestureRef.current = null;
    wavePointerRef.current.active = false;
    redrawWaveRef.current?.();
  }

  function handleWavePointerLeave(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" || !waveGestureRef.current) {
      wavePointerRef.current.active = false;
      redrawWaveRef.current?.();
    }
  }

  function handleWavePointerCancel() {
    waveGestureRef.current = null;
    suppressWaveClickRef.current = false;
    wavePointerRef.current.active = false;
    redrawWaveRef.current?.();
  }

  const recentReviews = useMemo(
    () => rawReviews === null ? [] : buildReviewExplorerRows(rawReviews, report.dateRange),
    [rawReviews, report.dateRange],
  );
  const topThemes = useMemo(
    () => report.topThemes.filter((theme) => theme.count > 0).slice(0, 3),
    [report.topThemes],
  );
  const themeEvidence = useMemo(
    () =>
      topThemes.map((theme) => {
        const quote =
          report.quotes.find((item) => item.theme === theme.name) ??
          drafts.weeklyPulse.supportingQuotes.find((item) => item.theme === theme.name);
        const review = recentReviews.find(
          (item) => item.theme === theme.name && (item.title || item.text),
        );
        return {
          theme,
          text: quote?.text ?? [review?.title, review?.text].filter(Boolean).join(" "),
          platform: quote?.platform ?? review?.platform ?? "",
          date: quote?.date ?? review?.date ?? "",
        };
      }),
    [drafts, recentReviews, report.quotes, topThemes],
  );
  const previewQuote = themeEvidence.find((item) => item.text);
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
      <div className={styles.overviewPage}>
        <section className={styles.overviewHero} aria-labelledby="overview-title">
          <div className={styles.overviewIntro}>
            <div className={styles.overviewEyebrow}>
              <span />
              CUSTOMER INTELLIGENCE
            </div>
            <h1 id="overview-title">Every review tells a story.</h1>
            <p>
              GrowwLens brings customer experiences together to uncover what
              matters, what frustrates and what deserves attention.
            </p>
            <label className={`${styles.uploadButton} ${styles.overviewUploadButton}`}>
              <input type="file" accept=".csv,text/csv" onChange={onFileChange} />
              {isAnalyzing ? "Analyzing reviews…" : "Upload CSV and analyse"}
              <span aria-hidden="true">↑</span>
            </label>
          </div>
          <div className={styles.pulseStage}>
            <button
              aria-controls="customer-investigation"
              aria-expanded={isPulseOpen}
              className={styles.livingWaveButton}
              onClick={(event) => {
                if (suppressWaveClickRef.current) {
                  event.preventDefault();
                  suppressWaveClickRef.current = false;
                  return;
                }
                setIsPulseOpen((open) => !open);
              }}
              onPointerCancel={handleWavePointerCancel}
              onPointerDown={handleWavePointerDown}
              onPointerLeave={handleWavePointerLeave}
              onPointerMove={handleWavePointerMove}
              onPointerUp={handleWavePointerUp}
              type="button"
            >
              <svg
                aria-hidden="true"
                className={styles.livingWave}
                focusable="false"
                ref={waveSvgRef}
                viewBox="0 0 420 150"
              >
                {Array.from({ length: 9 }, (_, index) => (
                  <path
                    className={
                      index === 8
                        ? styles.livingWaveTraceMain
                        : index % 2 === 0
                          ? styles.livingWaveTraceFaint
                          : styles.livingWaveTraceSoft
                    }
                    d="M12 75 C80 75 140 75 210 75 S340 75 408 75"
                    key={index}
                  />
                ))}
              </svg>
              <span className={styles.waveInstruction}>
                {isPulseOpen
                  ? "Close customer insights"
                  : "Move or touch the wave · tap to explore insights"}
                <span aria-hidden="true">{isPulseOpen ? "−" : "↘"}</span>
              </span>
            </button>
          </div>
        </section>

        {(error || uploadPersistenceNotice) && (
          <div className={styles.errorBanner} role="alert">
            {error && <><span>Couldn’t analyze this file.</span> {error}</>}
            {uploadPersistenceNotice && (
              <><span> Uploaded CSV storage notice.</span> {uploadPersistenceNotice}</>
            )}
          </div>
        )}

        <section className={styles.datasetContext} aria-label="Selected review dataset">
          <div className={styles.datasetContextMain}>
            <span className={styles.datasetContextLabel}>CURRENT DATASET</span>
            <strong>{sourceName}</strong>
            <span>
              {report.totalReviews.toLocaleString("en-IN")} reviews ·{" "}
              {displayDate(report.dateRange.from)} – {displayDate(report.dateRange.to)}
            </span>
          </div>
          <div className={styles.datasetContextStatus}>
            <span className={isAnalyzing ? styles.contextStatusBusy : ""} />
            <div>
              <strong role="status">{analysisStatus}</strong>
              <small>
                {rawReviews === null
                  ? "Precomputed demo snapshot"
                  : `${rawReviews.length.toLocaleString("en-IN")} original rows available in this browser`}
              </small>
            </div>
          </div>
          {rawReviews !== null && (
            <button className={styles.overviewResetButton} onClick={resetDemo} type="button">
              Reset demo
            </button>
          )}
        </section>
        <p className={styles.overviewPrivacy}>
          Your uploaded CSV and review text stay in this browser. Themes are
          identified with a transparent keyword-based triage.
        </p>

        <section
          aria-labelledby="investigation-title"
          className={styles.investigationSection}
          hidden={!isPulseOpen}
          id="customer-investigation"
          ref={investigationRef}
        >
          <div className={styles.investigationHeading}>
            <span className={styles.overviewSectionEyebrow}>CUSTOMER INVESTIGATION</span>
            <h2 id="investigation-title">Worth a closer look.</h2>
            <p>
              The most frequent themes in the current review window, with the
              customer words that brought them into focus.
            </p>
          </div>
          {themeEvidence.length > 0 ? (
            <div className={styles.investigationList}>
              {themeEvidence.map(({ theme, text, platform, date }, index) => (
                <article className={styles.investigationTheme} key={theme.name}>
                  <div className={styles.investigationThemeHeading}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <h3>{theme.name}</h3>
                  </div>
                  <div className={styles.investigationEvidence}>
                    <span>WHAT CUSTOMERS ARE DISCUSSING</span>
                    {text ? (
                      <blockquote>
                        “{text}”
                        <cite>{[platform, date ? displayDate(date) : ""].filter(Boolean).join(" · ")}</cite>
                      </blockquote>
                    ) : (
                      <p>No quoted review is available for this theme in the selected dataset.</p>
                    )}
                  </div>
                  <div className={styles.investigationFooter}>
                    <span>
                      {theme.count.toLocaleString("en-IN")} reviews · {theme.sharePct}% of analyzed rows
                    </span>
                    <Link href={`/reviews?theme=${encodeURIComponent(theme.name)}`}>
                      Explore reviews <span aria-hidden="true">↗</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className={styles.overviewEmptyState}>
              No recurring themes were identified in this dataset yet.
            </p>
          )}
          <p className={styles.overviewMethodNote}>
            Volume reflects keyword matches in this report, not a measure of
            sentiment or proof of a trend.
          </p>
        </section>

        <section className={styles.howItWorks} aria-labelledby="how-it-works-title">
          <div className={styles.howItWorksHeading}>
            <span className={styles.overviewSectionEyebrow}>A CLEARER WAY TO LISTEN</span>
            <h2 id="how-it-works-title">From many voices to a useful next step.</h2>
          </div>
          <ol className={styles.processSteps}>
            <li>
              <span>01</span>
              <h3>Listen</h3>
              <p>Bring customer reviews together from the selected review dataset.</p>
            </li>
            <li>
              <span>02</span>
              <h3>Find patterns</h3>
              <p>Spot recurring themes, concerns and fee-related confusion.</p>
            </li>
            <li>
              <span>03</span>
              <h3>Turn insights into action</h3>
              <p>Shape a weekly pulse with evidence-backed observations and product ideas.</p>
            </li>
          </ol>
        </section>

        <section className={styles.pulsePreview} aria-labelledby="pulse-preview-title">
          <div className={styles.pulsePreviewIntro}>
            <span className={styles.overviewSectionEyebrow}>THE OUTPUT</span>
            <h2 id="pulse-preview-title">A weekly pulse, grounded in customer evidence.</h2>
            <p>{drafts.weeklyPulse.summary}</p>
            <Link href="/outputs#weekly-product-pulse" className={styles.pulsePreviewLink}>
              Explore the full Weekly Product Pulse <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <article className={styles.pulsePreviewNote}>
            <div className={styles.previewNoteTopline}>
              <span>WEEKLY PRODUCT PULSE</span>
              <span>{report.totalReviews.toLocaleString("en-IN")} reviews</span>
            </div>
            <h3>Key customer themes</h3>
            {topThemes.length > 0 ? (
              <ul className={styles.previewThemeList}>
                {topThemes.map((theme) => (
                  <li key={theme.name}>
                    <span>{theme.name}</span>
                    <span>{theme.count.toLocaleString("en-IN")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.overviewEmptyState}>No themes are available for this dataset.</p>
            )}
            {previewQuote && (
              <blockquote className={styles.previewQuote}>
                “{previewQuote.text}”
                <cite>{previewQuote.platform} · {displayDate(previewQuote.date)}</cite>
              </blockquote>
            )}
            {drafts.weeklyPulse.actionIdeas[0] && (
              <div className={styles.previewAction}>
                <span>A PRODUCT IDEA</span>
                <p>{drafts.weeklyPulse.actionIdeas[0]}</p>
              </div>
            )}
          </article>
        </section>

        <details className={styles.overviewMethodDetails}>
          <summary>How are themes identified?</summary>
          <p>
            Reviews are assigned to the first matching theme from a fixed,
            inspectable keyword list. This is a triage layer, not semantic AI
            clustering. The analysis uses the latest 12-week window in the
            selected dataset.
          </p>
        </details>
      </div>
    </WorkspaceShell>
  );
}

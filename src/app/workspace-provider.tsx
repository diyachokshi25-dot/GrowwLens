"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { demoReport } from "@/lib/demo-report";
import { buildTemplateDraft } from "@/lib/product-outputs";
import type { ProductDrafts } from "@/lib/product-outputs";
import { analyzeReviews } from "@/lib/review-intelligence";
import type { ReviewIntelligence, ReviewRow } from "@/lib/review-intelligence";
import { loadReviewUpload } from "@/lib/review-upload-storage";

type DraftGenerator = "template" | "groq";

type WorkspaceState = {
  report: ReviewIntelligence;
  setReport: Dispatch<SetStateAction<ReviewIntelligence>>;
  rawReviews: ReviewRow[] | null;
  setRawReviews: Dispatch<SetStateAction<ReviewRow[] | null>>;
  sourceCsvFile: File | null;
  setSourceCsvFile: Dispatch<SetStateAction<File | null>>;
  uploadPersistenceNotice: string;
  setUploadPersistenceNotice: Dispatch<SetStateAction<string>>;
  sourceName: string;
  setSourceName: Dispatch<SetStateAction<string>>;
  drafts: ProductDrafts;
  setDrafts: Dispatch<SetStateAction<ProductDrafts>>;
  draftGenerator: DraftGenerator;
  setDraftGenerator: Dispatch<SetStateAction<DraftGenerator>>;
};

const WorkspaceContext = createContext<WorkspaceState | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [report, setReport] = useState(demoReport);
  const [rawReviews, setRawReviews] = useState<ReviewRow[] | null>(null);
  const [sourceCsvFile, setSourceCsvFile] = useState<File | null>(null);
  const [sourceName, setSourceName] = useState("Groww reviews · 12-week sample");
  const [drafts, setDrafts] = useState(() => buildTemplateDraft(demoReport, "2026-12-02"));
  const [draftGenerator, setDraftGenerator] = useState<DraftGenerator>("template");
  const [uploadPersistenceNotice, setUploadPersistenceNotice] = useState("");

  useEffect(() => {
    let isMounted = true;
    loadReviewUpload()
      .then((upload) => {
        if (!isMounted || !upload) return;
        const restoredReport = analyzeReviews(upload.rows);
        setReport(restoredReport);
        setRawReviews(upload.rows);
        setSourceCsvFile(upload.file);
        setSourceName(upload.file.name);
        setDrafts(buildTemplateDraft(restoredReport, undefined, upload.rows));
        setDraftGenerator("template");
      })
      .catch(() => {
        if (isMounted) {
          setUploadPersistenceNotice(
            "The saved CSV could not be restored. Upload the original file again to enable its download.",
          );
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{
        report,
        setReport,
        rawReviews,
        setRawReviews,
        sourceCsvFile,
        setSourceCsvFile,
        uploadPersistenceNotice,
        setUploadPersistenceNotice,
        sourceName,
        setSourceName,
        drafts,
        setDrafts,
        draftGenerator,
        setDraftGenerator,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider.");
  }
  return workspace;
}

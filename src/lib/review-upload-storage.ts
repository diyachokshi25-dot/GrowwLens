import type { ReviewRow } from "./review-intelligence";

type StoredReviewUpload = {
  version: 1;
  file: File;
  rows: ReviewRow[];
};

const DATABASE_NAME = "growwlens-review-workspace";
const STORE_NAME = "uploads";
const UPLOAD_KEY = "current";

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Browser storage is not available."));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open browser storage."));
    request.onblocked = () => reject(new Error("Browser storage is blocked by another tab."));
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStoredReviewUpload(value: unknown): value is StoredReviewUpload {
  return (
    isRecord(value) &&
    value.version === 1 &&
    typeof File !== "undefined" &&
    value.file instanceof File &&
    Array.isArray(value.rows) &&
    value.rows.every(isRecord)
  );
}

export async function saveReviewUpload(file: File, rows: ReviewRow[]): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(
      { version: 1, file, rows } satisfies StoredReviewUpload,
      UPLOAD_KEY,
    );
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not save the uploaded CSV."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Saving the uploaded CSV was aborted."));
    };
  });
}

export async function loadReviewUpload(): Promise<StoredReviewUpload | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(UPLOAD_KEY);
    let result: unknown;
    request.onsuccess = () => {
      result = request.result;
    };
    transaction.oncomplete = () => {
      database.close();
      if (result === undefined) {
        resolve(null);
      } else if (isStoredReviewUpload(result)) {
        resolve(result);
      } else {
        reject(new Error("The saved CSV record is invalid."));
      }
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not read the saved CSV."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Reading the saved CSV was aborted."));
    };
  });
}

export async function clearReviewUpload(): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(UPLOAD_KEY);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error("Could not clear the saved CSV."));
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error("Clearing the saved CSV was aborted."));
    };
  });
}

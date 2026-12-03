import { createHash } from "node:crypto";
import pg from "pg";
import type { ActionState, WorkflowAction } from "./workflow-schema.js";

const { Pool } = pg;
const ACTION_STALE_AFTER_MS = 120_000;

export type StoredAction = {
  action: WorkflowAction;
  status: ActionState;
  externalId: string | null;
  url: string | null;
  message: string | null;
  updatedAt: string;
};

type ActionRow = {
  action: WorkflowAction;
  content_hash: string;
  status: ActionState;
  external_id: string | null;
  external_url: string | null;
  public_message: string | null;
  updated_at: Date;
};

export type ClaimResult =
  | { kind: "claimed" }
  | { kind: "success"; action: StoredAction }
  | { kind: "running"; action: StoredAction };

const globalForPool = globalThis as typeof globalThis & {
  growwlensMcpPool?: pg.Pool;
  growwlensMcpSchemaReady?: Promise<void>;
};

function getPool(): pg.Pool {
  const connectionString = process.env.MCP_DATABASE_URL;
  if (!connectionString) {
    throw new Error("MCP_DATABASE_URL is not configured.");
  }
  globalForPool.growwlensMcpPool ??= new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
  });
  return globalForPool.growwlensMcpPool;
}

async function ensureSchema(): Promise<void> {
  globalForPool.growwlensMcpSchemaReady ??= getPool()
    .query(`
      CREATE TABLE IF NOT EXISTS growwlens_workflow_actions (
        run_id UUID NOT NULL,
        action TEXT NOT NULL CHECK (action IN ('notion', 'gmail')),
        content_hash TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('running', 'success', 'failed')),
        external_id TEXT,
        external_url TEXT,
        public_message TEXT,
        attempt_count INTEGER NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (run_id, action)
      )
    `)
    .then(() => undefined)
    .catch((error: unknown) => {
      globalForPool.growwlensMcpSchemaReady = undefined;
      throw error;
    });
  await globalForPool.growwlensMcpSchemaReady;
}

function toStoredAction(row: ActionRow): StoredAction {
  return {
    action: row.action,
    status: row.status,
    externalId: row.external_id,
    url: row.external_url,
    message: row.public_message,
    updatedAt: row.updated_at.toISOString(),
  };
}

export function hashWorkflowPayload(payload: unknown): string {
  return createHash("sha256").update(stableJson(payload)).digest("hex");
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function claimAction(
  runId: string,
  action: WorkflowAction,
  contentHash: string,
): Promise<ClaimResult> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO growwlens_workflow_actions
        (run_id, action, content_hash, status)
       VALUES ($1, $2, $3, 'running')
       ON CONFLICT (run_id, action) DO NOTHING`,
      [runId, action, contentHash],
    );
    const result = await client.query<ActionRow>(
      `SELECT action, content_hash, status, external_id, external_url,
              public_message, updated_at
       FROM growwlens_workflow_actions
       WHERE run_id = $1 AND action = $2
       FOR UPDATE`,
      [runId, action],
    );
    const row = result.rows[0];
    if (!row) throw new Error("Could not load the workflow action record.");
    if (row.content_hash !== contentHash) {
      throw new Error("This run ID is already bound to different approved content.");
    }

    if (row.status === "success") {
      await client.query("COMMIT");
      return { kind: "success", action: toStoredAction(row) };
    }

    if (
      row.status === "running" &&
      Date.now() - row.updated_at.getTime() < ACTION_STALE_AFTER_MS
    ) {
      await client.query("COMMIT");
      return { kind: "running", action: toStoredAction(row) };
    }

    await client.query(
      `UPDATE growwlens_workflow_actions
       SET status = 'running', public_message = NULL, updated_at = NOW(),
           attempt_count = attempt_count + 1
       WHERE run_id = $1 AND action = $2`,
      [runId, action],
    );
    await client.query("COMMIT");
    return { kind: "claimed" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function finishAction(
  runId: string,
  action: WorkflowAction,
  result: { externalId: string; url: string; message: string },
): Promise<StoredAction> {
  await ensureSchema();
  const response = await getPool().query<ActionRow>(
    `UPDATE growwlens_workflow_actions
     SET status = 'success', external_id = $3, external_url = $4,
         public_message = $5, updated_at = NOW()
     WHERE run_id = $1 AND action = $2
     RETURNING action, content_hash, status, external_id, external_url,
               public_message, updated_at`,
    [runId, action, result.externalId, result.url, result.message],
  );
  const row = response.rows[0];
  if (!row) throw new Error("Could not save the successful action result.");
  return toStoredAction(row);
}

export async function failAction(
  runId: string,
  action: WorkflowAction,
  message: string,
): Promise<StoredAction> {
  await ensureSchema();
  const response = await getPool().query<ActionRow>(
    `UPDATE growwlens_workflow_actions
     SET status = 'failed', public_message = $3, updated_at = NOW()
     WHERE run_id = $1 AND action = $2
     RETURNING action, content_hash, status, external_id, external_url,
               public_message, updated_at`,
    [runId, action, message],
  );
  const row = response.rows[0];
  if (!row) throw new Error("Could not save the failed action result.");
  return toStoredAction(row);
}

export async function getRunActions(runId: string): Promise<StoredAction[]> {
  await ensureSchema();
  const response = await getPool().query<ActionRow>(
    `SELECT action, content_hash, status, external_id, external_url,
            public_message, updated_at
     FROM growwlens_workflow_actions
     WHERE run_id = $1
     ORDER BY action`,
    [runId],
  );
  return response.rows.map(toStoredAction);
}

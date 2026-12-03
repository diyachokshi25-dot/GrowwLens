import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import pg from "pg";

const { Pool } = pg;
export const WORKFLOW_SESSION_COOKIE = "growwlens_workflow_session";
export const WORKFLOW_SESSION_SECONDS = 8 * 60 * 60;

const globalForPool = globalThis as typeof globalThis & {
  growwlensWorkflowPool?: pg.Pool;
  growwlensWorkflowSchemaReady?: Promise<void>;
};

function getPool(): pg.Pool {
  const connectionString = process.env.WORKFLOW_DATABASE_URL;
  if (!connectionString) throw new Error("WORKFLOW_DATABASE_URL is not configured.");
  globalForPool.growwlensWorkflowPool ??= new Pool({
    connectionString,
    max: 3,
    connectionTimeoutMillis: 8_000,
    idleTimeoutMillis: 30_000,
  });
  return globalForPool.growwlensWorkflowPool;
}

async function ensureSchema(): Promise<void> {
  globalForPool.growwlensWorkflowSchemaReady ??= (async () => {
    const pool = getPool();
    await Promise.all([
      pool.query(`
        CREATE TABLE IF NOT EXISTS growwlens_workflow_sessions (
          token_hash TEXT PRIMARY KEY,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `),
      pool.query(`
        CREATE TABLE IF NOT EXISTS growwlens_workflow_rate_limits (
          bucket_hash TEXT PRIMARY KEY,
          window_started_at TIMESTAMPTZ NOT NULL,
          request_count INTEGER NOT NULL
        )
      `),
    ]);
    await Promise.all([
      pool.query(`
        CREATE INDEX IF NOT EXISTS growwlens_workflow_sessions_expiry_idx
        ON growwlens_workflow_sessions (expires_at)
      `),
      pool.query(`
        CREATE INDEX IF NOT EXISTS growwlens_workflow_rate_limits_window_idx
        ON growwlens_workflow_rate_limits (window_started_at)
      `),
    ]);
  })()
    .then(() => undefined)
    .catch((error: unknown) => {
      globalForPool.growwlensWorkflowSchemaReady = undefined;
      throw error;
    });
  await globalForPool.growwlensWorkflowSchemaReady;
}

function getSessionSecret(): string {
  const secret = process.env.WORKFLOW_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("WORKFLOW_SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashBucket(value: string): string {
  return createHmac("sha256", getSessionSecret()).update(value).digest("hex");
}

export function isWorkflowCodeValid(candidate: string): boolean {
  const expected = process.env.GROWWLENS_WORKFLOW_ACCESS_CODE;
  if (!expected) throw new Error("GROWWLENS_WORKFLOW_ACCESS_CODE is not configured.");
  const expectedHash = createHash("sha256").update(expected).digest();
  const candidateHash = createHash("sha256").update(candidate).digest();
  return timingSafeEqual(expectedHash, candidateHash);
}

export async function consumeWorkflowRateLimit(
  bucket: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<boolean> {
  await ensureSchema();
  await getPool().query(`
    DELETE FROM growwlens_workflow_sessions WHERE expires_at <= NOW();
    DELETE FROM growwlens_workflow_rate_limits
    WHERE window_started_at < NOW() - INTERVAL '1 day';
  `);
  const result = await getPool().query<{ request_count: number }>(
    `INSERT INTO growwlens_workflow_rate_limits
       (bucket_hash, window_started_at, request_count)
     VALUES ($1, NOW(), 1)
     ON CONFLICT (bucket_hash) DO UPDATE SET
       request_count = CASE
         WHEN growwlens_workflow_rate_limits.window_started_at
           <= NOW() - ($2 * INTERVAL '1 second') THEN 1
         ELSE growwlens_workflow_rate_limits.request_count + 1
       END,
       window_started_at = CASE
         WHEN growwlens_workflow_rate_limits.window_started_at
           <= NOW() - ($2 * INTERVAL '1 second') THEN NOW()
         ELSE growwlens_workflow_rate_limits.window_started_at
       END
     RETURNING request_count`,
    [hashBucket(bucket), windowSeconds],
  );
  return (result.rows[0]?.request_count ?? maxRequests + 1) <= maxRequests;
}

export async function createWorkflowSession(): Promise<string> {
  await ensureSchema();
  const token = randomBytes(32).toString("base64url");
  await getPool().query(
    `INSERT INTO growwlens_workflow_sessions (token_hash, expires_at)
     VALUES ($1, NOW() + ($2 * INTERVAL '1 second'))`,
    [hashToken(token), WORKFLOW_SESSION_SECONDS],
  );
  return token;
}

export async function getWorkflowSessionHash(request: Request): Promise<string | null> {
  const token = getCookie(request.headers.get("cookie"), WORKFLOW_SESSION_COOKIE);
  if (!token) return null;
  await ensureSchema();
  const tokenHash = hashToken(token);
  const result = await getPool().query<{ token_hash: string }>(
    `UPDATE growwlens_workflow_sessions
     SET last_seen_at = NOW()
     WHERE token_hash = $1 AND expires_at > NOW()
     RETURNING token_hash`,
    [tokenHash],
  );
  return result.rows[0]?.token_hash ?? null;
}

export async function deleteWorkflowSession(request: Request): Promise<void> {
  const token = getCookie(request.headers.get("cookie"), WORKFLOW_SESSION_COOKIE);
  if (!token) return;
  await ensureSchema();
  await getPool().query(
    "DELETE FROM growwlens_workflow_sessions WHERE token_hash = $1",
    [hashToken(token)],
  );
}

export function workflowSessionCookie(token: string, secure: boolean): string {
  return [
    `${WORKFLOW_SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${WORKFLOW_SESSION_SECONDS}`,
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function clearWorkflowSessionCookie(secure: boolean): string {
  return [
    `${WORKFLOW_SESSION_COOKIE}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function getClientAddress(request: Request): string {
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function getCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) return valueParts.join("=") || null;
  }
  return null;
}
